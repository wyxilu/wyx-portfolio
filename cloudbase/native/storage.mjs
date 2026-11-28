import {createHash,randomUUID} from 'node:crypto';

const colors = new Set(['yellow','pink','blue','coral','green']);
const idPattern = /^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/;
const unavailable = '留言存储暂时无法连接，请稍后重试。';

export async function openStorage(env) {
  const base = new URL(env.GUESTBOOK_STORAGE_ORIGIN);
  const bucket = encodeURIComponent(env.GUESTBOOK_STORAGE_BUCKET ?? 'wyxportfolio-guestbook');
  const secret = env.GUESTBOOK_STORAGE_SERVICE_KEY;
  if (base.protocol !== 'https:' || !secret) {
    throw new Error('Configure the CloudBase storage HTTPS origin and server-side service_role key.');
  }
  const prefix = '/v1/storages/object';
  const object = name => `${prefix}/${bucket}/${encodeURIComponent(name)}`;
  const nameOf = id => `note-${id}.json`;
  async function storage(path, method = 'GET', data, upsert = false) {
    const result = await fetch(new URL(path,base),{
      method,redirect:'error',signal:AbortSignal.timeout(9500),
      headers:{Authorization:`Bearer ${secret}`,...(data === undefined ? {} : {'Content-Type':'application/json'}),
        ...(upsert ? {'x-upsert':'true'} : {})},
      body:data === undefined ? undefined : JSON.stringify(data)
    });
    if (result.status === 404 || result.status === 409) return {status:result.status};
    if (!result.ok) throw new Error(`CloudBase storage returned HTTP ${result.status}`);
    return {status:result.status,data:await result.json()};
  }
  async function list() {
    const names = [];
    let cursor;
    do {
      const {data} = await storage(`${prefix}/list/${bucket}`,'POST',{prefix:'note-',limit:100,cursor});
      if (!Array.isArray(data?.objects)) throw new Error('Invalid CloudBase storage listing');
      for (const item of data.objects) {
        if (typeof item.name === 'string' && idPattern.test(item.name.slice(5,-5)) && item.name.startsWith('note-') && item.name.endsWith('.json')) names.push(item.name);
      }
      if (data.hasNext && (!data.nextCursor || data.nextCursor === cursor)) throw new Error('Missing next storage cursor');
      cursor = data.hasNext ? data.nextCursor : undefined;
    } while (cursor);
    const notes = [];
    for (let offset=0;offset<names.length;offset+=12) {
      const batch = await Promise.all(names.slice(offset,offset+12).map(name=>storage(object(name))));
      for (const {data} of batch) if (data) notes.push(data);
    }
    return notes.sort((a,b)=>b.createdAt.localeCompare(a.createdAt)||b.id.localeCompare(a.id));
  }
  const seed = env.GUESTBOOK_SEED_JSON;
  if (seed) {
    const marker = 'import-'+createHash('sha256').update(seed).digest('hex')+'.json';
    if ((await storage(object(marker))).status === 404) {
      const notes = JSON.parse(seed);
      if (!Array.isArray(notes)) throw new Error('Invalid guestbook seed');
      for (const note of notes) {
        if (!idPattern.test(note.id) || !colors.has(note.color) || note.status !== 'published') throw new Error('Invalid seed note');
        await storage(object(nameOf(note.id)),'POST',note);
      }
      await storage(object(marker),'POST',{complete:true});
    }
  }
  await storage(`${prefix}/list/${bucket}`,'POST',{prefix:'note-',limit:1}).then(({data})=>{
    if (!Array.isArray(data?.objects)) throw new Error('CloudBase bucket unavailable');
  });

  const windowMs = 600000;
  const rate = new Map();
  let windowStart = 0;
  return async (request,response,{isOwner,origin}) => {
    const fail = (status,error) => response.status(status).json({error});
    response.set('Cache-Control','no-store');
    const method = request.method;
    const path = new URL(request.originalUrl,origin).pathname;
    const admin = path === '/api/notes/admin' || path.startsWith('/api/notes/admin/');
    if (admin && !isOwner) return fail(403,'仅站长可管理留言。');
    if (method !== 'GET' && (request.get('sec-fetch-site') === 'cross-site' ||
        request.get('origin') && request.get('origin') !== origin)) return fail(403,'请求来源无效。');
    try {
      if (method === 'GET' && ['/api/notes','/api/notes/admin'].includes(path)) {
        const offset = Number(request.query.offset ?? 0);
        if (!Number.isSafeInteger(offset)||offset<0||offset>18000) return fail(400,'分页参数无效。');
        const notes = (await list()).filter(note=>admin || note.status==='published');
        return response.json({notes:notes.slice(offset,offset+18),total:notes.length,next:notes.length>offset+18?offset+18:null});
      }
      if (method === 'POST' && path === '/api/notes') {
        let data;
        try { data=JSON.parse(request.body); } catch { return fail(400,'请检查留言。'); }
        const message = typeof data?.message === 'string' ? data.message.trim() : '';
        const author = typeof data?.author === 'string' ? data.author.trim().replace(/\s+/g,' ') : '';
        const color = data?.color;
        const id = data?.submissionId ?? randomUUID();
        if (!message || [...message].length>200 || [...author].length>20 || !colors.has(color) || typeof id !== 'string' || !idPattern.test(id)) {
          return fail(400,'请检查留言、署名长度和颜色。');
        }
        const target = object(nameOf(id));
        const reply = note => note && note.message===message && note.author===(author||'匿名访客') && note.color===color
          ? response.status(201).json({note}) : fail(409,'留言已变更，请重新提交。');
        const existing = await storage(target);
        if (existing.data) return reply(existing.data);
        const clock = Math.floor(Date.now()/windowMs);
        if (clock!==windowStart) {rate.clear();windowStart=clock;}
        // Apply a per-client budget plus a shared cap, without trusting browser-supplied proxy headers.
        const client = request.socket.remoteAddress ?? 'unknown';
        const count = rate.get(client) ?? 0;
        const global = rate.get('total') ?? 0;
        if (count>=30 || global>=60) {
          response.set('Retry-After','600');
          return fail(429,'留言太频繁，请稍后再试。');
        }
        rate.set(client,count+1);rate.set('total',global+1);
        const note={id,message,author:author||'匿名访客',color,createdAt:new Date().toISOString(),status:'published',rotation:parseInt(id.slice(0,4),16)%7-3};
        const saved=await storage(target,'POST',note);
        if (saved.status===404) throw new Error('CloudBase bucket unavailable');
        return reply(saved.status===409 ? (await storage(target)).data : note);
      }
      const id = path.slice('/api/notes/admin/'.length);
      if (admin && idPattern.test(id) && ['DELETE','PATCH'].includes(method)) {
        const target = object(nameOf(id));
        const current = await storage(target);
        if (!current.data) return fail(404,'留言不存在。');
        if (method==='DELETE') await storage(target,'DELETE');
        else {
          let status;
          try { status=JSON.parse(request.body).status; } catch { return fail(400,'审核状态无效。'); }
          if (!['published','pending','hidden'].includes(status)) return fail(400,'审核状态无效。');
          const edited = await storage(target,'PUT',{...current.data,status},true);
          if (edited.status===404) return fail(404,'留言不存在。');
        }
        return response.json({ok:true});
      }
      return fail(404,'未找到接口。');
    } catch (error) {
      console.warn('Guestbook storage request failed:',error.message);
      return fail(503,unavailable);
    }
  };
}
