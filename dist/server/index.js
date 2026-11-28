const colors = new Set(['yellow','pink','blue','coral','green']);
const idPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const columns = 'id, message, author, color, createdAt, status, rotation';
const batchSize = 18;

function json(value, status = 200, headers = {}) {
  return Response.json(value,{
    status,
    headers:{'Cache-Control':'no-store','X-Content-Type-Options':'nosniff', ...headers}
  });
}

function clean(value, singleLine = false) {
  if (typeof value !== 'string') return null;
  const text = value.normalize('NFC').replace(/\r\n?/g,'\n')
    .replace(/[\u0000-\u0008\u000b-\u001f\u007f\u202a-\u202e\u2066-\u2069]/g,'').trim();
  return singleLine ? text.replace(/\s+/g,' ') : text;
}

async function body(request) {
  if (!request.headers.get('content-type')?.startsWith('application/json')) return null;
  const reader = request.body?.getReader();
  if (!reader) return null;
  const decoder = new TextDecoder();
  let size = 0;
  let value = '';
  for (;;) {
    const chunk = await reader.read();
    if (chunk.done) break;
    size += chunk.value.length;
    if (size > 4096) { await reader.cancel(); return null; }
    value += decoder.decode(chunk.value,{stream:true});
  }
  try { return JSON.parse(value + decoder.decode()); } catch { return null; }
}

function isOwner(request, env) {
  return Boolean(env.NOTES_OWNER_ID &&
    request.headers.get('oai-authenticated-user-id') === env.NOTES_OWNER_ID);
}

async function allowSubmission(request, env, externalVisitor) {
  const actor = (externalVisitor ? null : request.headers.get('oai-authenticated-user-id')) ??
    request.headers.get('cf-connecting-ip') ?? 'unknown';
  const window = Math.floor(Date.now()/600000);
  const digest = await crypto.subtle.digest('SHA-256',new TextEncoder().encode(`${env.NOTES_OWNER_ID ?? ''}:${window}:${actor}`));
  const fingerprint = Array.from(new Uint8Array(digest),(byte) => byte.toString(16).padStart(2,'0')).join('');
  const result = await env.DB.prepare(
    'INSERT INTO guestbook_rate (fingerprint, window, count) VALUES (?, ?, 1) ON CONFLICT(fingerprint, window) DO UPDATE SET count = count + 1 WHERE count < 4 RETURNING count'
  ).bind(fingerprint,window).first();
  return Boolean(result);
}

async function feed(env, params, moderator) {
  const offset = Number(params.get('offset') ?? 0);
  if (!Number.isSafeInteger(offset) || offset < 0 || offset > 18000) return json({error:'分页参数无效。'},400);
  const where = moderator ? '' : "WHERE status = 'published'";
  const [page,total] = await env.DB.batch([
    env.DB.prepare(`SELECT ${columns} FROM guestbook_notes ${where} ORDER BY createdAt DESC, id DESC LIMIT ? OFFSET ?`).bind(batchSize+1,offset),
    env.DB.prepare(`SELECT count(*) AS count FROM guestbook_notes ${where}`)
  ]);
  return json({
    notes:page.results.slice(0,batchSize),
    total:total.results[0].count,
    next:page.results.length > batchSize ? offset+batchSize : null
  });
}

function replay(note, message, author, color) {
  if (note?.message !== message || note.author !== (author || '匿名访客') || note.color !== color) {
    return json({error:'留言已变更，请重新提交。'},409);
  }
  return json({note},201);
}

async function api(request, env, url, externalVisitor) {
  const {method} = request;
  const owner = isOwner(request,env);
  if (!externalVisitor && method !== 'GET' && (
    request.headers.get('sec-fetch-site') === 'cross-site' ||
    (request.headers.has('origin') && request.headers.get('origin') !== url.origin)
  )) return json({error:'请求来源无效。'},403);

  if (url.pathname === '/api/notes' && method === 'GET') return feed(env,url.searchParams,false);

  if (url.pathname === '/api/notes' && method === 'POST') {
    const data = await body(request);
    const message = clean(data?.message);
    const author = clean(data?.author ?? '',true);
    if (!message || [...message].length > 200 || author === null || [...author].length > 20 || !colors.has(data?.color)) {
      return json({error:'请检查留言、署名长度和颜色。'},400);
    }
    if (data.submissionId !== undefined && !idPattern.test(data.submissionId)) return json({error:'留言标识无效。'},400);
    const id = data.submissionId ?? crypto.randomUUID();
    const prior = await env.DB.prepare(`SELECT ${columns} FROM guestbook_notes WHERE id = ?`).bind(id).first();
    if (prior) return replay(prior,message,author,data.color);
    if (!await allowSubmission(request,env,externalVisitor)) return json({error:'留言太频繁，请稍后再试。'},429,{'Retry-After':'600'});
    const note = {
      id,message,author:author || '匿名访客',color:data.color,createdAt:new Date().toISOString(),
      status:env.NOTES_AUTO_PUBLISH === 'true' ? 'published' : 'pending',
      rotation:parseInt(id.slice(0,4),16)%7-3
    };
    const [stored] = await env.DB.batch([
      env.DB.prepare(`INSERT INTO guestbook_notes (${columns}) VALUES (?,?,?,?,?,?,?) ON CONFLICT(id) DO NOTHING RETURNING ${columns}`).bind(...Object.values(note)),
      env.DB.prepare('DELETE FROM guestbook_rate WHERE window < ?').bind(Math.floor(Date.now()/600000)-6)
    ]);
    const saved = stored.results[0] ?? await env.DB.prepare(`SELECT ${columns} FROM guestbook_notes WHERE id = ?`).bind(id).first();
    return replay(saved,message,author,data.color);
  }

  if (url.pathname === '/api/notes/admin' && method === 'GET') {
    return owner ? feed(env,url.searchParams,true) : json({error:'仅站长可管理留言。'},403);
  }

  const id = url.pathname.startsWith('/api/notes/admin/') ? url.pathname.slice(17) : '';
  if (idPattern.test(id) && ['PATCH','DELETE'].includes(method)) {
    if (!owner) return json({error:'仅站长可管理留言。'},403);
    if (method === 'DELETE') {
      const deleted = await env.DB.prepare('DELETE FROM guestbook_notes WHERE id = ? RETURNING id').bind(id).first();
      return deleted ? json({ok:true}) : json({error:'留言不存在。'},404);
    }
    const data = await body(request);
    if (!['published','hidden','pending'].includes(data?.status)) return json({error:'审核状态无效。'},400);
    const row = await env.DB.prepare('UPDATE guestbook_notes SET status = ? WHERE id = ? RETURNING id').bind(data.status,id).first();
    return row ? json({ok:true}) : json({error:'留言不存在。'},404);
  }
  return json({error:'未找到接口。'},404);
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (!url.pathname.startsWith('/api/')) return env.ASSETS.fetch(request);
    const origin = request.headers.get('origin');
    const allowedOrigins = (env.NOTES_PUBLIC_ORIGIN ?? '').split(',').map(value => value.trim());
    const externalVisitor = Boolean(origin && origin !== url.origin &&
      allowedOrigins.includes(origin) && url.pathname === '/api/notes');
    const cors = new Headers({Vary:'Origin'});
    if (externalVisitor) cors.set('Access-Control-Allow-Origin',origin);

    if (request.method === 'OPTIONS' && externalVisitor) {
      cors.set('Access-Control-Allow-Methods','GET, POST');
      cors.set('Access-Control-Allow-Headers','Content-Type');
      return new Response(null,{status:204,headers:cors});
    }

    let response;
    try {
      response = await api(request,env,url,externalVisitor);
    } catch {
      response = json({error:'留言服务暂时不可用，请稍后重试。'},503);
    }
    response.headers.append('Vary','Origin');
    if (externalVisitor) response.headers.set('Access-Control-Allow-Origin',origin);
    return response;
  }
};
