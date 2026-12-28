import {createServer} from 'node:http';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync, mkdirSync, existsSync, writeFileSync, readdirSync, unlinkSync} from 'node:fs';
import {resolve,dirname,extname,sep} from 'node:path';
import worker from './server/worker.js';
import {createLocalAi} from './server/local-ai.js';
import {draft as fallbackDraft} from './public/engine.js';
const port = Number(process.env.PORT || 8766);
const base = 'http://127.0.0.1:'+port;
const data = resolve(process.env.ACERVO_DATA || 'data');
const ai = createLocalAi();
mkdirSync(data, {recursive:true, mode:0o700});
const db = new DatabaseSync(data+'/items.db');
if (!db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name='items'").get()) {
  db.exec(readFileSync('drizzle/0000_items.sql','utf8'));
}
const DB = {prepare(sql){
  const stmt=db.prepare(sql);
  return {bind(...args) {return {
    first:()=>stmt.get(...args),all:()=>({results:stmt.all(...args)}),run:()=>({meta:stmt.run(...args)})
  }}};
}};
const file = key => data + '/' + key;
const BUCKET = {
  head(key) { if(existsSync(file(key))) return JSON.parse(readFileSync(file(key)+'.json','utf8')); },
  put(key,bytes,opts) {
    if (this.head(key)) return null;
    mkdirSync(dirname(file(key)),{recursive:true,mode:0o700});
    writeFileSync(file(key)+'.json',JSON.stringify(opts));
    writeFileSync(file(key),bytes);
    return opts;
  },
  get(key) {const obj=this.head(key);return obj && {...obj,body:readFileSync(file(key))};},
  list({prefix}) {const keys=existsSync(file(prefix))?readdirSync(file(prefix)).filter(k=>!k.endsWith('.json')):[];
    return {objects:keys.map(k=>({key:prefix+k})),truncated:false};},
  delete(keys) {for (const k of [keys].flat()) for (const suffix of ['', '.json']) if(existsSync(file(k)+suffix)) unlinkSync(file(k)+suffix);}
};
const types={'.webmanifest':'application/manifest+json','.png':'image/png','.wasm':'application/wasm','.bin':'application/octet-stream','.html':'text/html; charset=utf-8','.css':'text/css','.js':'text/javascript','.webp':'image/webp','.woff2':'font/woff2','.svg':'image/svg+xml','.txt':'text/plain'};
const ASSETS={fetch(req) {
  const root=resolve('dist/client');
  const target=resolve(root,'.'+(new URL(req.url).pathname==='/'?'/index.html':new URL(req.url).pathname));
  if(!target.startsWith(root+sep)||!existsSync(target)) return new Response('404',{status:404});
  return new Response(readFileSync(target),{headers:{'Content-Type':types[extname(target)]||'application/octet-stream','Cache-Control':'no-store'}});
}};
function send(res, status, body) {
  res.writeHead(status, {'Content-Type':'application/json; charset=utf-8','Cache-Control':'private, no-store'});
  res.end(JSON.stringify(body));
}
async function readJson(req, limit=16*1024) {
  const chunks=[];
  let size=0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size>limit) return null;
    chunks.push(chunk);
  }
  return JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}');
}
createServer(async(req,res)=>{
  try{
    if(req.headers.host!==new URL(base).host) {res.writeHead(403).end();return;}
    const url = new URL(base+req.url);
    if (url.pathname === '/api/ai/status' && req.method === 'GET') {
      return send(res, 200, await ai.status());
    }
    if (url.pathname === '/api/ai/draft' && req.method === 'POST') {
      if (req.headers.origin !== base) return send(res, 403, {error:'Origem não autorizada.'});
      if ((req.headers['content-type']||'').split(';')[0].trim() !== 'application/json') {
        return send(res, 415, {error:'Envia a ficha em JSON.'});
      }
      let fields;
      try { fields = await readJson(req); }
      catch { return send(res, 400, {error:'JSON inválido.'}); }
      if (!fields) return send(res, 413, {error:'A ficha excede o limite.'});
      try { return send(res, 200, await ai.draft(fields)); }
      catch {
        const fallback = fallbackDraft(fields);
        if (!fallback.title) return send(res, 503, {error:'A IA local não conseguiu escrever o anúncio.'});
        return send(res, 200, {...fallback, source:'modelo'});
      }
    }
    const headers=new Headers(req.headers);
    headers.set('oai-authenticated-user-id','local');
    const init={method:req.method,headers};
    if(!['GET','HEAD'].includes(req.method)) Object.assign(init,{body:req,duplex:'half'});
    const response=await worker.fetch(new Request(base+req.url,init),{DB,BUCKET,ASSETS,BRAVE_SEARCH_API_KEY:process.env.BRAVE_SEARCH_API_KEY});
    if (url.pathname === '/api/config' && req.method === 'GET') {
      const config = await response.json();
      return send(res, response.status, {...config, ai: await ai.status()});
    }
    res.writeHead(response.status,Object.fromEntries(response.headers));
    res.end(Buffer.from(await response.arrayBuffer()));
  }catch(e){console.error(e.message);res.writeHead(500).end();}
}).listen(port,'127.0.0.1',()=>console.log(base));
