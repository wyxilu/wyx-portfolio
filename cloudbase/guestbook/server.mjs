import {createServer} from 'node:http';

const frontend = new URL(process.env.GUESTBOOK_FRONTEND_ORIGIN ??
  'https://wyxportfolio-wangyixuan-d6gaxmh2ocdcc0617.webapps.tcloudbase.com').origin;
const upstream = new URL('/api/notes', process.env.GUESTBOOK_UPSTREAM_ORIGIN ??
  'https://wang-yixuan-portfolio.noblelemur128.chatgpt.site');
const headers = {
  'Content-Type': 'application/json; charset=utf-8',
  'Cache-Control': 'no-store',
  'X-Content-Type-Options': 'nosniff'
};

function error(response, status, message) {
  response.writeHead(status, headers).end(JSON.stringify({error:message}));
}

createServer(async (request, response) => {
  const url = new URL(request.url, frontend);
  if (url.pathname === '/healthz' && request.method === 'GET') {
    response.writeHead(200,headers).end('{"ok":true}');
    return;
  }
  if (url.pathname !== '/api/notes') return error(response,404,'未找到留言接口。');
  const {method} = request;
  if (method !== 'GET' && method !== 'POST') return error(response,405,'请求方法无效。');
  if (request.headers.origin && request.headers.origin !== frontend) {
    return error(response,403,'请求来源无效。');
  }

  let body;
  try {
    if (method === 'POST') {
      const type = request.headers['content-type']?.split(';')[0].trim().toLowerCase();
      if (type !== 'application/json') return error(response,415,'请提交 JSON 留言。');
      const chunks = [];
      let size = 0;
      for await (const chunk of request) {
        size += chunk.length;
        if (size > 4096) return error(response,413,'留言内容过长。');
        chunks.push(chunk);
      }
      body = Buffer.concat(chunks);
    }

    const target = new URL(upstream);
    if (method === 'GET' && url.searchParams.has('offset')) {
      target.searchParams.set('offset',url.searchParams.get('offset'));
    }
    const result = await fetch(target,{
      method,body,
      headers:{Origin:frontend,...(body ? {'Content-Type':'application/json'} : {})},
      redirect:'error',
      signal:AbortSignal.timeout(12000)
    });
    const contentType = result.headers.get('content-type');
    if (!contentType?.includes('application/json')) {
      console.warn('Guestbook upstream returned a non-JSON response', {
        host: target.hostname, status: result.status, contentType
      });
      return error(response,502,'共享留言服务暂时无法访问。');
    }
    const retry = result.headers.get('retry-after');
    const payload = await result.text();
    response.writeHead(result.status,retry ? {...headers,'Retry-After':retry} : headers);
    response.end(payload);
  } catch (failure) {
    console.warn('Guestbook upstream request failed', {
      host: upstream.hostname, error: failure.name, code: failure.cause?.code
    });
    if (response.headersSent) response.end();
    else error(response,503,'共享留言服务暂时无法连接，请稍后重试。');
  }
}).listen(Number(process.env.PORT ?? 8080),'0.0.0.0');
