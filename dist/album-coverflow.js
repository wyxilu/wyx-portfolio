export class AlbumCoverFlow {
  constructor(albums, {select, onClose, simulated}) {
    this.albums = albums;
    this.select = select;
    this.onClose = onClose;
    this.index = Math.floor((albums.length-1)/2);
    this.wheelDelta = 0;
    this.drag = null;
    this.pending = false;
    this.reduced = matchMedia('(prefers-reduced-motion: reduce)');
    this.dialog = document.createElement('dialog');
    this.dialog.className = 'album-menu';
    this.dialog.setAttribute('aria-labelledby','album-menu-title');
    this.dialog.innerHTML = `
      <header class="album-menu-header">
        <h1 id="album-menu-title">唱片库</h1>
        <span class="album-motion-note" ${simulated ? '' : 'hidden'}>耳机动作模拟</span>
        <button type="button" class="album-close" aria-label="关闭唱片库" autofocus>×</button>
      </header>
      <div class="album-stage" aria-label="滑动或使用方向键浏览专辑"></div>
      <footer class="album-footer">
        <button type="button" class="album-prev" aria-label="上一张专辑">←</button>
        <div class="album-selection">
          <span class="album-count"></span>
          <h2 class="album-name" aria-live="polite"></h2>
        </div>
        <button type="button" class="album-next" aria-label="下一张专辑">→</button>
        <button type="button" class="album-playlist" aria-expanded="false" aria-controls="album-tracks">Playlist ↗</button>
      </footer>
      <aside class="album-tracks" id="album-tracks" aria-label="歌单" inert>
        <header><div><span>PLAYLIST</span><h2 class="playlist-title"></h2></div>
          <button type="button" class="playlist-close" aria-label="收起歌单">×</button>
        </header>
        <ol></ol>
        <p class="playlist-notice" role="status"></p>
      </aside>`;
    document.body.append(this.dialog);
    const find = (css) => this.dialog.querySelector(css);
    this.stage = find('.album-stage');
    this.panel = find('.album-tracks');
    this.playlist = find('.album-playlist');
    this.closeButton = find('.album-close');
    this.previous = find('.album-prev');
    this.next = find('.album-next');
    this.name = find('.album-name');
    this.count = find('.album-count');
    this.notice = find('.playlist-notice');
    this.cards = albums.map((album,i) => {
      const card = document.createElement('button');
      card.type = 'button';
      card.className = 'album-cover';
      card.setAttribute('aria-label',album.title);
      card.style.setProperty('--accent',album.accent);
      const image = document.createElement('img');
      image.decoding = 'async';
      image.alt = '';
      image.draggable = false;
      image.style.objectPosition = album.position;
      const label = document.createElement('span');
      label.textContent = album.title;
      card.append(image,label);
      card.addEventListener('click', () => {
        this.activateAlbum(i);
      });
      this.stage.append(card);
      return card;
    });
    this.closeButton.addEventListener('click', () => this.close());
    this.previous.addEventListener('click', () => this.selectAlbum(this.index-1));
    this.next.addEventListener('click', () => this.selectAlbum(this.index+1));
    this.playlist.addEventListener('click', () => this.setPanel(!this.panelOpen));
    find('.playlist-close').addEventListener('click', () => this.setPanel(false,true));
    this.panel.addEventListener('click', (event) => {
      const button = event.target.closest('[data-track]');
      if (button) this.playTrack(Number(button.dataset.track));
    });
    this.dialog.addEventListener('click', (event) => {
      if (this.panelOpen && !event.target.closest('.album-tracks,.album-stage,.album-footer,.album-close')) {
        this.setPanel(false);
      } else if (event.target === this.dialog) this.close();
    });
    this.dialog.addEventListener('keydown', (event) => this.keydown(event));
    this.dialog.addEventListener('cancel', (event) => { event.preventDefault(); this.close(); });
    // Some browsers target the perspective stage at the exposed edge of a rotated card.
    this.stage.addEventListener('click', (event) => {
      if (event.target !== this.stage || this.suppressClick) return;
      let hit = -1;
      this.cards.forEach((card,i) => {
        const rect = card.getBoundingClientRect();
        if (!card.hasAttribute('data-distant') && event.clientX >= rect.left && event.clientX <= rect.right &&
            event.clientY >= rect.top && event.clientY <= rect.bottom &&
            (hit === -1 || Math.abs(i-this.index)<Math.abs(hit-this.index))) hit = i;
      });
      if (hit !== -1) this.activateAlbum(hit);
    });
    this.stage.addEventListener('wheel', (event) => this.wheel(event), {passive:false});
    this.stage.addEventListener('pointerdown', (event) => {
      if (!event.isPrimary || event.button !== 0) return;
      this.drag = {id:event.pointerId,x:event.clientX};
      this.suppressClick = false;
    });
    this.stage.addEventListener('pointermove', (event) => {
      if (this.drag?.id !== event.pointerId) return;
      if (event.pointerType === 'mouse' && Math.abs(event.clientX-this.drag.x)>9 && !this.stage.hasPointerCapture(event.pointerId)) {
        this.stage.setPointerCapture(event.pointerId);
      }
    });
    this.stage.addEventListener('pointerup', (event) => {
      if (this.drag?.id !== event.pointerId) return;
      const distance = event.clientX - this.drag.x;
      this.drag = null;
      this.suppressClick = Math.abs(distance)>12;
      if (Math.abs(distance)>35) this.selectAlbum(this.index-Math.sign(distance)*Math.min(3,Math.max(1,Math.round(Math.abs(distance)/170))));
      setTimeout(() => { this.suppressClick = false; }, 0);
    });
    this.stage.addEventListener('pointercancel', () => { this.drag = null; });
    this.selectAlbum(this.index);
  }

  activateAlbum(index) {
    if (this.suppressClick || this.pending) return;
    this.selectAlbum(index);
    if (!this.panelOpen) this.setPanel(true);
  }

  selectAlbum(index) {
    if (this.pending) return;
    const previous = this.index;
    this.index = Math.max(0,Math.min(this.albums.length-1,index));
    this.cards.forEach((card,i) => {
      const offset = i-this.index;
      const distance = Math.abs(offset);
      card.style.setProperty('--offset', offset);
      card.style.setProperty('--depth', `${-distance*118}px`);
      card.style.setProperty('--angle', `${-Math.sign(offset)*Math.min(62, distance ? 33+distance*9 : 0)}deg`);
      card.style.setProperty('--shade',distance ? Math.max(.52,.88-distance*.11) : 1);
      card.style.zIndex = this.albums.length-distance;
      card.setAttribute('aria-pressed',String(!distance));
      card.toggleAttribute('data-distant',distance>3);
      card.tabIndex=distance>3 ? -1 : 0;
      const image=card.querySelector('img');
      if (distance<=1 && !image.hasAttribute('src')) image.src=this.albums[i].art;
      if (distance<=1) image.fetchPriority=distance===0 ? 'high' : 'low';
    });
    this.name.textContent = this.albums[this.index].title;
    this.count.textContent = `${String(this.index+1).padStart(2,'0')} / ${String(this.albums.length).padStart(2,'0')}`;
    this.previous.disabled = this.index === 0;
    this.next.disabled = this.index === this.albums.length-1;
    if (this.panelOpen && previous !== this.index) this.setPanel(true);
  }

  wheel(event) {
    if (event.ctrlKey) return;
    event.preventDefault();
    const delta = Math.abs(event.deltaX)>Math.abs(event.deltaY) ? event.deltaX : event.deltaY;
    const now = performance.now();
    if (now-(this.lastWheel ?? 0)>240) this.wheelDelta = 0;
    this.lastWheel = now;
    this.wheelDelta += delta*(event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? 80 : 1);
    if (Math.abs(this.wheelDelta)<58 || now-(this.lastStep ?? -500)<290) return;
    this.selectAlbum(this.index+Math.sign(this.wheelDelta));
    this.lastStep = now;
    this.wheelDelta = 0;
  }

  keydown(event) {
    if (event.key === 'Escape') {
      event.preventDefault();
      event.stopPropagation();
      if (this.panelOpen) this.setPanel(false,true);
      else this.close();
    } else if (['ArrowLeft','ArrowRight'].includes(event.key)) {
      event.preventDefault();
      event.stopPropagation();
      this.selectAlbum(this.index+(event.key === 'ArrowLeft' ? -1 : 1));
    }
  }

  setPanel(open, restoreFocus = false) {
    if (this.pending && !open) return;
    this.panelOpen = open;
    this.panel.inert = !open;
    this.playlist.setAttribute('aria-expanded',String(open));
    this.dialog.toggleAttribute('data-playlist',open);
    if (open) {
      const album = this.albums[this.index];
      this.notice.textContent = '';
      this.panel.querySelector('.playlist-title').textContent = album.title;
      const list = this.panel.querySelector('ol');
      list.replaceChildren();
      album.tracks.forEach((track,i) => {
        const row = document.createElement('li');
        const button = document.createElement('button');
        button.type = 'button';
        button.dataset.track = i;
        button.disabled = !track.src;
        if (this.trackId === track.id) button.setAttribute('aria-current','true');
        for (const [className,content] of [
          ['track-action',track.src ? '▶' : '–'],['track-title',track.title],
          ['track-artist',track.originalAlbum ? `${track.artist} · ${track.originalAlbum}` : track.artist],['track-duration',track.duration]
        ]) {
          const label = document.createElement('span');
          label.className = className;
          label.textContent = content;
          button.append(label);
        }
        if (track.src) button.setAttribute('aria-label',`播放 ${track.title}`);
        row.append(button);
        list.append(row);
      });
      this.panel.querySelector('.playlist-close').focus({preventScroll:true});
    } else if (restoreFocus) this.playlist.focus({preventScroll:true});
  }

  async playTrack(index) {
    if (this.pending) return;
    const track = this.albums[this.index].tracks[index];
    if (!track?.src) return;
    this.pending = true;
    this.notice.textContent = '正在加载试听…';
    let ok = false;
    try { ok = await this.select(track); }
    finally { this.pending = false; }
    this.notice.textContent = ok ? '' : '播放未开始，请重试。';
  }

  open(state = {}) {
    if (this.dialog.open) return true;
    const index = this.albums.findIndex(({id}) => id === state.currentAlbum);
    this.trackId = state.currentTrack?.id;
    this.setPanel(false);
    if (index>=0) this.selectAlbum(index);
    this.dialog.showModal();
    requestAnimationFrame(() => { if (this.dialog.open && !this.closing) this.dialog.dataset.visible = ''; });
    return true;
  }

  async close(prepareScene) {
    if (!this.dialog.open || this.closing) return;
    this.closing = true;
    this.pending = false;
    this.setPanel(false);
    if (prepareScene && !this.reduced.matches) {
      this.dialog.dataset.returning = '';
      await Promise.race([prepareScene(), new Promise(resolve => setTimeout(resolve,260))]);
    }
    this.dialog.removeAttribute('data-visible');
    if (!this.reduced.matches) await new Promise(resolve => setTimeout(resolve,prepareScene ? 520 : 280));
    this.dialog.close();
    delete this.dialog.dataset.returning;
    this.closing = false;
    this.onClose();
  }
}
