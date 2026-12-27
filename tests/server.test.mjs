import worker from '../server/worker.js';
import { readFileSync } from 'node:fs';
import { randomUUID } from 'node:crypto';
import { DatabaseSync } from 'node:sqlite';
import assert from 'node:assert/strict';

const db = new DatabaseSync(':memory:');
db.exec(readFileSync('drizzle/0000_items.sql', 'utf8'));
const DB = {
  prepare(sql) {
    const stmt = db.prepare(sql);
    return { bind(...args) {return {
      first: () => stmt.get(...args),
      all: () => ({results:stmt.all(...args)}),
      run: () => ({ meta: stmt.run(...args) }),
    }} };
  }
};
const files = new Map();
const BUCKET = {
  put(key, bytes, attrs) {
    if (files.has(key) && attrs.onlyIf.etagDoesNotMatch === '*') return null;
    files.set(key, {key, body:bytes, ...attrs});
    return files.get(key);
  },
  list({prefix}) { return {objects:Array.from(files.values()).filter(f=>f.key.startsWith(prefix)),truncated:false}; },
  delete(keys) {
    for (const key of [keys].flat()) files.delete(key);
  },
  get(key) { return files.get(key); },
  head(key) { return files.get(key); }
};
const origin = 'https://owner.site';
const ASSETS = {fetch: async () => new Response('asset')};
const api = async (method,resource,owner='owner',body,site = origin) => {
  const headers = {origin:site};
  if (owner) headers['oai-authenticated-user-id']=owner;
  if (body && !(body instanceof Uint8Array)) {
    body=JSON.stringify(body);
    headers['content-type']='application/json';
  } else if (body) headers['content-type']='image/png';
  return worker.fetch(new Request(origin+resource, { method, headers, body }), {DB,BUCKET,ASSETS});
};
const id=randomUUID(), photo=randomUUID();
const path='/api/items/'+id, url='/api/photos/'+id+'/'+photo;
const image=new Uint8Array([137,80,78,71,13,10,26,10,0,0,0,1]);
const item={ id, photos:[photo], cover:photo, revision:0, test:'Descrição' };
assert.equal((await api('GET','/api/items',null)).status,401);
assert.equal((await api('PUT',path,'owner',item,'https://different.site')).status,403);
assert.equal((await api('PUT',path,'owner',item)).status,422);
assert.equal((await api('PUT',url,'owner',new Uint8Array(9*1024*1024))).status,413);
assert.equal((await api('PUT',url,'owner',new Uint8Array(20))).status,415);
assert.equal((await api('PUT',url,'owner',image)).status,200);
assert.equal((await api('PUT',url,'owner',image)).status,200);
assert.equal((await api('PUT',url,'owner',new Uint8Array([...image,1]))).status,409);
for (const user of ['owner','other']) {
  if (user === 'other') assert.equal((await api('PUT',url,user,image)).status,200);
  const created = await api('PUT',path,user,item);
  assert.equal(created.status,200);
  const result = await created.json();
  assert.equal(result.test,item.test);
  assert.equal(result.revision,1);
  assert.equal((await api('PUT',path,user,item)).status,409);
  assert.equal((await (await api('PUT',path,user,result)).json()).revision,2);
  assert.equal((await api('PUT',path,user,result)).status,409);
  assert.equal((await api('DELETE',path+'?revision=1',user)).status,409);
  assert.equal((await api('GET',url,user)).status,200);
  assert.equal((await (await api('GET','/api/items',user)).json()).length,1);
}
assert.equal((await api('GET',url,'third')).status,404);
assert.equal((await api('DELETE',path+'?revision=2','owner')).status,200);
assert.equal((await api('DELETE',path+'?revision=2','owner')).status,200);
assert.equal((await api('GET',url,'owner')).status,404);
assert.equal((await api('GET',url,'other')).status,200);
assert.equal((await (await api('GET','/api/items','owner')).json()).length,0);
assert.equal((await (await api('GET','/api/items','other')).json()).length,1);
assert.equal((await api('PUT',url,'owner',image)).status,404);
assert.equal((await api('GET','/')).status,200);
const receipt=randomUUID(), orphan=randomUUID();
assert.equal((await api('PUT','/api/photos/'+id+'/'+receipt,'other',image)).status,200);
assert.equal((await api('PUT','/api/photos/'+id+'/'+orphan,'other',image)).status,200);
const withReceipt=await (await api('GET','/api/items','other')).json();
assert.equal((await api('PUT',path,'other',{...withReceipt[0],receipts:[receipt]})).status,200);
assert.equal((await api('GET','/api/photos/'+id+'/'+orphan,'other')).status,200);
assert.equal((await api('GET','/api/photos/'+id+'/'+receipt,'other')).status,200);
const savedReceipt= (await (await api('GET','/api/items','other')).json())[0];
assert.equal((await api('PUT',path,'other',{...savedReceipt,receipts:[photo]})).status,400);
assert.equal((await api('PUT',path,'other',{...savedReceipt,receipts:[]})).status,200);
assert.equal((await api('GET','/api/photos/'+id+'/'+receipt,'other')).status,404);
assert.equal((await api('PUT',path,'other',{...(await (await api('GET','/api/items','other')).json())[0],receipts:[randomUUID()]})).status,422);
assert.equal((await api('PUT',path,'other',{...(await (await api('GET','/api/items','other')).json())[0],receipts:['bad']})).status,400);
console.log('PASS: D1 SQLite + R2 in-memory, upload, MIME and size, isolation, revisions, sessions, origin, delete/retry, assets.');
const dropId=randomUUID(), secret=randomUUID();
const deliver=(method,path,body,user,email,key=secret)=>{
  const headers=new Headers({origin,'X-Acervo-Delivery':key});
  if(user)headers.set('oai-authenticated-user-id',user);
  if(email)headers.set('oai-authenticated-user-email',email);
  if(body)headers.set('content-type',body===image?'image/png':'application/json');
  return worker.fetch(new Request(origin+path,{method,headers,body:body===image?body:JSON.stringify(body)}),
    {DB,BUCKET,ASSETS,ACERVO_DROP_SECRET:secret,ACERVO_DROP_ID:dropId,ACERVO_DROP_OWNER:'studio@example.org'});
};
const photoPath='/api/photos/'+dropId+'/'+photo, itemPath='/api/items/'+dropId;
const payload={...item,id:dropId};
assert.equal((await deliver('PUT',photoPath,image,null,null,'wrong')).status,401);
assert.equal((await deliver('PUT',url,image)).status,401);
assert.equal((await deliver('PUT',photoPath,image)).status,200);
assert.equal((await deliver('PUT',itemPath,payload)).status,200);
assert.equal((await deliver('GET',photoPath)).status,401);
assert.equal((await deliver('PUT',itemPath,payload)).status,409);
assert.equal((await deliver('GET',photoPath,undefined,'visitor','visitor@example.org')).status,404);
const mine=await (await deliver('GET','/api/items',undefined,'recipient','studio@example.org')).json();
assert.equal(mine.length,1);
assert.equal(mine[0].id,dropId);
assert.equal((await deliver('GET',photoPath,undefined,'recipient','studio@example.org')).status,200);
assert.equal((await deliver('PUT',itemPath,mine[0],'recipient','studio@example.org')).status,200);
assert.equal((await deliver('DELETE',itemPath+'?revision=2',undefined,'recipient','studio@example.org')).status,200);
assert.equal((await deliver('PUT',itemPath,payload)).status,409);
console.log('PASS: single delivery, owner, inventory, privacy, revision and deletion');
