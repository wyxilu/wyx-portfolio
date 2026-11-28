#!/usr/bin/env python3
"""Incrementally import local music into an assets/music/imported directory."""
import argparse
from collections import defaultdict
from concurrent.futures import ThreadPoolExecutor
from hashlib import sha256
from pathlib import Path, PurePosixPath
import json
import re
import shutil
import subprocess
import tempfile
import unicodedata
import zipfile

AUDIO = {'.mp3','.m4a','.aac','.wav','.flac','.opus','.ogg','.aiff','.alac'}
ART = {'.jpg','.jpeg','.png','.webp','.avif'}
PLACEHOLDER = 'assets/music/cover-placeholder.svg'


def key(text):
    return re.sub(r'[\W_]+','',unicodedata.normalize('NFKC',text).casefold())


def group_name(text):
    return re.sub(r'(?:[ _.-]*(?:part|vol(?:ume)?)[ _.-]*|(?<=\D)\s*)\d+$','',text,flags=re.I).strip() or text


def execute(*args):
    return subprocess.run(args,check=True,capture_output=True).stdout


def ffmpeg(*args):
    return execute('ffmpeg','-nostdin','-v','error','-y',*map(str,args))


def sources(inputs, staging):
    for index, path in enumerate(inputs):
        if path.suffix.lower() == '.zip':
            with zipfile.ZipFile(path) as archive:
                for item in archive.infolist():
                    parts = PurePosixPath(item.filename).parts
                    if item.is_dir() or not parts or parts[0] == '__MACOSX' or any(part.startswith('.') for part in parts):
                        continue
                    if Path(parts[-1]).suffix.lower() not in AUDIO | ART:
                        continue
                    target = staging / str(index) / str(item.header_offset) / parts[-1]
                    target.parent.mkdir(parents=True,exist_ok=True)
                    with archive.open(item) as origin,target.open('wb') as destination:
                        shutil.copyfileobj(origin,destination)
                    parents = parts[:-1]
                    if parents and key(group_name(parents[0])) == key(group_name(path.stem)):
                        parents = parents[1:]
                    yield group_name(path.stem),parents,target,f'{path.name}/{item.filename}'
        elif path.is_dir():
            for file in sorted(path.rglob('*')):
                if file.is_file() and file.suffix.lower() in AUDIO | ART:
                    yield group_name(path.name),file.relative_to(path).parts[:-1],file,str(file.relative_to(path))
        elif path.suffix.lower() in AUDIO | ART:
            yield '',(),path,path.name


def probe(item):
    group,parents,path,origin = item
    metadata = json.loads(execute('ffprobe','-v','error','-show_format','-show_streams','-of','json',str(path)))
    audio = next(stream for stream in metadata['streams'] if stream['codec_type']=='audio')
    art = next((stream for stream in metadata['streams'] if stream.get('disposition',{}).get('attached_pic')),None)
    tags = {k.lower():v.strip() for k,v in {**audio.get('tags',{}),**metadata['format'].get('tags',{})}.items() if v.strip()}
    pcm = ffmpeg('-i',path,'-map','0:a:0','-ac',2,'-ar',44100,'-f','hash','-hash','SHA256','-')
    digest = pcm.decode().strip().split('=',1)[1]
    return group,parents,path,origin,audio['codec_name'],art,tags,float(metadata['format'].get('duration') or audio.get('duration') or 0),digest


def artwork(source,output,stream=None):
    mapping = ['-map',f"0:{stream['index']}"] if stream else []
    ffmpeg('-i',source,*mapping,'-frames:v',1,'-vf',
           'scale=680:680:force_original_aspect_ratio=decrease','-c:v','libwebp','-quality','84',output)


def process(args):
    out = args.output
    out.mkdir(parents=True,exist_ok=True)
    manifest = out/'library.json'
    current = json.loads(manifest.read_text(encoding='utf-8')) if manifest.exists() else {}
    albums = current.get('albums',[])
    lookup = {a['id']:a for a in albums}
    seen = {t['id'] for album in albums for t in album['tracks']}
    aliases = {**current.get('aliases',{}), **dict(pair.split('=',1) for pair in args.alias)}
    with tempfile.TemporaryDirectory() as stage:
        items = list(sources(args.inputs,Path(stage)))
        cover_files = defaultdict(list)
        for group,parents,path,_ in items:
            if path.suffix.lower() in ART:
                cover_files[(key(group),tuple(map(key,parents)))].append(path)
        with ThreadPoolExecutor(max_workers=4) as pool:
            records = list(pool.map(probe,(i for i in items if i[2].suffix.lower() in AUDIO)))
        canonical = {key(group):group for group, *_ in records}
        for group,_,_,_,_,_,tags,_,_ in records:
            artist = tags.get('album_artist') or tags.get('albumartist') or tags.get('artist')
            if artist and key(artist)==key(group):
                canonical[key(group)] = artist
        added = 0
        duplicates = []
        for group,parents,path,origin,codec,picture,tags,seconds,digest in records:
            title_inferred = 'title' not in tags
            filename = path.stem
            artist = tags.get('artist')
            title = tags.get('title')
            if not title or not artist:
                parts = re.split(r'\s+-\s+|(?<=[\u3400-\u9fff])-(?=[\u3400-\u9fff])',filename,maxsplit=1)
                if len(parts)==2:
                    first,last = parts
                    if key(aliases.get(last,last)) == key(group):
                        first,last = last,first
                    artist,title = artist or first,title or last
            title = title or (filename if filename else '曲名待确认')
            grouped = canonical[key(group)] or tags.get('album_artist') or tags.get('albumartist') or artist or '歌手待确认'
            for name,correct in aliases.items():
                if key(name)==key(grouped):
                    grouped = correct
            # A named subfolder (or a separately covered album archive) is an explicit album group.
            scope = tuple(map(key,parents))
            album_name = parents[-1] if parents else grouped
            exact_art = cover_files.get((key(group),scope),[])
            tagged_album = tags.get('album')
            named_art = next((art for art in exact_art if tagged_album and key(art.stem)==key(tagged_album)),None)
            if named_art and not parents:
                album_name = tagged_album
                scope = (key(album_name),)
                exact_art = [named_art]
            album_id = sha256(('/'.join((key(grouped),*scope))).encode()).hexdigest()[:16]
            album = lookup.get(album_id)
            if album is None:
                performer = tags.get('album_artist') or tags.get('albumartist') or grouped
                album = {'id':album_id,'title':album_name,'groupArtist':performer,'art':PLACEHOLDER,
                         'artSource':'placeholder','accent':'#d0a960','position':'center','tracks':[]}
                lookup[album_id]=album
                albums.append(album)
            if exact_art and album['artSource'] != 'uploaded':
                name = f'{album_id}-cover.webp'
                artwork(exact_art[0],out/name)
                album.update(art=f'assets/music/imported/{name}',artSource='uploaded')
            elif picture and album['artSource']=='placeholder':
                name = f'{album_id}-cover.webp'
                artwork(path,out/name,picture)
                album.update(art=f'assets/music/imported/{name}',artSource='embedded')
            if digest in seen:
                duplicates.append(origin)
                continue
            # Publish a browser-compatible stream while preserving the original upload.
            if codec=='mp3':
                ext,opts = '.mp3',['-c:a','copy']
            elif codec=='aac':
                ext,opts = '.m4a',['-c:a','copy','-movflags','+faststart']
            else:
                ext,opts = '.mp3',['-c:a','libmp3lame','-q:a','2']
            dest = digest+ext
            ffmpeg('-i',path,'-map','0:a:0','-map_metadata','-1',*opts,out/dest)
            duration = round(seconds)
            album['tracks'].append({
                'id':digest,'album':album_id,'title':title,'artist':artist or '歌手待确认',
                'originalAlbum':tags.get('album'),'metadataSource':'filename' if title_inferred else 'tags',
                'duration':f'{duration//60}:{duration%60:02d}','seconds':seconds,
                'src':f'assets/music/imported/{dest}','sourceFormat':path.suffix.lower().lstrip('.')
            })
            seen.add(digest)
            added+=1
        # An independently supplied, named cover can upgrade a known release.
        for group,parents,path,_ in items:
            if path.suffix.lower() not in ART:
                continue
            named = [a for a in albums if key(a['title'])==key(path.stem)]
            if len(named)==1 and named[0]['artSource']!='uploaded':
                album = named[0]
                name = f"{album['id']}-cover.webp"
                artwork(path,out/name)
                album.update(art=f'assets/music/imported/{name}',artSource='uploaded')
    albums = sorted((a for a in albums if a['tracks']),key=lambda a:a['title'].casefold())
    staged = manifest.with_suffix('.tmp')
    staged.write_text(json.dumps({'albums':albums,'aliases':aliases},ensure_ascii=False,indent=2)+'\n',encoding='utf-8')
    staged.replace(manifest)
    print(json.dumps({'albums':len(albums),'tracks':sum(len(a['tracks']) for a in albums),
                      'added':added,'duplicates':duplicates},ensure_ascii=False))


if __name__=='__main__':
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--output',type=Path,required=True)
    parser.add_argument('--alias',action='append',default=[],metavar='NAME=GROUP')
    parser.add_argument('inputs',nargs='+',type=Path)
    process(parser.parse_args())
