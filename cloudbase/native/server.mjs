import express from 'express';
import {createHash,createHmac,timingSafeEqual} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {DatabaseSync} from 'node:sqlite';
import {openStorage} from './storage.mjs';

const project = resolve(process.env.GUESTBOOK_PROJECT_DIR ?? '.');
const password = process.env.GUESTBOOK_ADMIN_PASSWORD ?? '';
const origin = new URL(process.env.GUESTBOOK_FRONTEND_ORIGIN).origin;
if (password.length < 16) throw new Error('Set an admin password of at least 16 characters.');
const {default:worker} = await import(pathToFileURL(resolve(project,process.env.GUESTBOOK_WORKER_PATH ?? 'dist/server/index.js')));
const storage = process.env.GUESTBOOK_STORAGE_ORIGIN ? await openStorage(process.env) : null;
function openSQLite() {
  const db = new DatabaseSync(resolve(process.env.GUESTBOOK_DATA_DIR ?? '/data','guestbook.sqlite'));
  db.exec('PRAGMA busy_timeout=5000; CREATE TABLE IF NOT EXISTS guestbook_imports (id TEXT PRIMARY KEY)');
  function transaction(action) {
    db.exec('BEGIN IMMEDIATE');
    try {
      const result = action();
      db.exec('COMMIT');
      return result;
    } catch (error) {
      db.exec('ROLLBACK');
      throw error;
    }
  }
  transaction(() => {
    if (!db.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name='guestbook_notes'").get()) {
      db.exec(readFileSync(resolve(project,'drizzle/0000_guestbook.sql'),'utf8'));
    }
    const seed = process.env.GUESTBOOK_SEED_JSON;
    if (!seed) return;
    const importId = createHash('sha256').update(seed).digest('hex');
    if (db.prepare('SELECT 1 FROM guestbook_imports WHERE id=?').get(importId)) return;
    const notes = JSON.parse(seed);
    if (!Array.isArray(notes)) throw new Error('GUESTBOOK_SEED_JSON must be an array.');
    const insert = db.prepare(`INSERT INTO guestbook_notes
      (id,message,author,color,createdAt,status,rotation) VALUES (?,?,?,?,?,'published',?)
      ON CONFLICT(id) DO NOTHING`);
    for (const {id,message,author,color,createdAt,rotation} of notes) {
      insert.run(id,message,author,color,createdAt,rotation);
    }
    db.prepare('INSERT INTO guestbook_imports VALUES (?)').run(importId);
  });

  return {
    prepare(sql) {
      const statement = db.prepare(sql);
      const bind = (...values) => ({
        all: () => ({results:statement.all(...values)}),
        first: () => statement.get(...values) ?? null
      });
      return {...bind(),bind};
    },
    batch: statements => transaction(() => statements.map(statement => statement.all()))
  };
}
const DB = storage ? undefined : openSQLite();

const sign = value => createHmac('sha256',password).update(value).digest('hex');
const matches = (left,right) => timingSafeEqual(Buffer.from(sign(left),'hex'),Buffer.from(sign(right),'hex'));
const app = express();
app.disable('x-powered-by');
app.get('/healthz',(_request,response) => response.json({ok:true}));

app.get('/api/notes/admin/login',(request,response) => {
  const auth = request.get('authorization') ?? '';
  const decoded = auth.startsWith('Basic ') ? Buffer.from(auth.slice(6),'base64').toString() : '';
  response.set('Cache-Control','no-store');
  if (!matches(decoded,`owner:${password}`)) {
    response.set('WWW-Authenticate','Basic realm="Portfolio guestbook", charset="UTF-8"').status(401).send('请使用站长账号登录。');
    return;
  }
  const expires = String(Date.now()+3600000);
  response.cookie('guestbook_owner',`${expires}.${sign(expires)}`,
    {httpOnly:true,secure:true,sameSite:'strict',maxAge:3600000,path:'/'}).redirect('/?manage-notes=1');
});

app.use('/api/notes',express.raw({type:() => true,limit:4096}),async (request,response) => {
  const url = new URL(request.originalUrl,origin);
  const headers = new Headers();
  for (const key of ['origin','sec-fetch-site','content-type']) {
    const value = request.get(key);
    if (value) headers.set(key,value);
  }
  if (request.socket.remoteAddress) headers.set('cf-connecting-ip',request.socket.remoteAddress);
  const token = /(?:^|;\s*)guestbook_owner=(\d+)\.([a-f0-9]{64})(?:;|$)/.exec(request.get('cookie') ?? '');
  const isOwner = Boolean(token && Number(token[1]) > Date.now() && matches(token[2],sign(token[1])));
  if (storage) return storage(request,response,{isOwner,origin});
  if (isOwner) {
    headers.set('oai-authenticated-user-id','owner');
  }
  const method = request.method;
  const result = await worker.fetch(new Request(url,{
    method,headers,body:['GET','HEAD'].includes(method) ? undefined : request.body
  }),{DB,NOTES_OWNER_ID:'owner'});
  response.status(result.status);
  result.headers.forEach((value,key) => response.set(key,value));
  response.send(Buffer.from(await result.arrayBuffer()));
});
app.use('/server',(_request,response) => response.sendStatus(404));
app.use(express.static(resolve(project,'dist'),{dotfiles:'deny',index:'index.html'}));
app.use((failure,_request,response,_next) => {
  response.status(failure.status === 413 ? 413 : 500).json({error:'留言服务暂时无法处理请求。'});
});
app.listen(Number(process.env.PORT ?? 8080),'0.0.0.0');
