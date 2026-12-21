import {test} from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync} from 'node:fs';
import worker from './worker.mjs';

async function fixture(t) {
  const db = new DatabaseSync(':memory:');
  db.exec(readFileSync(new URL('./schema.sql',import.meta.url),'utf8'));
  const env = {ADMIN_PASSWORD:'test',DB:{prepare(query){
    return {bind(...args){return {first:()=>db.prepare(query).get(...args)};}};
  }}};
  const origin = 'https://portfolio.test';
  const hash = await crypto.subtle.digest('SHA-256', new TextEncoder().encode('sessiontest'));
  db.prepare('INSERT INTO sessions VALUES (?,?)').run(Buffer.from(hash).toString('hex'),Date.now()+60000);
  const request = (path,body,auth=true) => worker.fetch(new Request(origin+path,{
    method:body?'POST':'GET',headers:{origin,'content-type':'application/json',cookie:auth?'__Host-portfolio=session':''},
    body:body && JSON.stringify(body)
  }),env);
  const publicTrail = async()=> (await (await request('/site',null,false)).json()).trail;
  const studio = async()=> (await (await request('/studio')).json());
  t.after(()=>db.close());
  return {request,studio,publicTrail};
}

test('work visibility survives edits and restores original ordering', async t=>{
  const {request,studio} = await fixture(t);
  const publicPieces = async()=> (await (await request('/site',null,false)).json()).pieces;
  const original = await publicPieces();
  const draft = await studio();
  draft.pieces[1].hidden = true;
  assert.equal((await request('/site',draft)).status,200);
  assert.deepEqual(await publicPieces(),original.filter((_,i)=>i!==1));
  const saved = await studio();
  assert.deepEqual(saved.pieces,draft.pieces);
  saved.pieces[1].title = 'Private draft';
  saved.pieces.forEach(p=>p.hidden=true);
  assert.equal((await request('/site',saved)).status,200);
  assert.deepEqual(await publicPieces(),[]);
  const restored = await studio();
  restored.pieces.forEach(p=>p.hidden=false);
  assert.equal((await request('/site',restored)).status,200);
  assert.deepEqual(await publicPieces(),original.map((p,i)=>({...p,hidden:false,title:i===1?'Private draft':p.title})));
});

test('trail visibility survives edits and reloads without changing the public format', async t=>{
  const {request,studio,publicTrail} = await fixture(t);
  const original = await publicTrail();
  assert.equal((await request('/studio',null,false)).status,401);
  const draft = await studio();
  draft.trail[2].hidden=true;
  draft.trail.push({url:'/media/12345678-1234-1234-1234-123456789abc.jpg',hidden:true});
  assert.equal((await request('/site',draft)).status,200);
  assert.deepEqual(await publicTrail(),original.filter((_,i)=>i!==2));
  const saved = await studio();
  assert.deepEqual(saved.trail,draft.trail);
  assert.equal((await request('/site',{...saved,trail:original})).status,409);
  saved.trail.forEach(item=>item.hidden=true);
  assert.equal((await request('/site',saved)).status,200);
  assert.deepEqual(await publicTrail(),[]);
  const restored = await studio();
  restored.trail.forEach(item=>item.hidden=false);
  assert.equal((await request('/site',restored)).status,200);
  assert.deepEqual(await publicTrail(),[...original,draft.trail.at(-1).url]);
});

test('gallery features survive publication and reject invalid flags', async t=>{
  const {request,studio} = await fixture(t);
  const draft = await studio();
  draft.pieces[0].featured = 'large';
  assert.equal((await request('/site',draft)).status,400);
  draft.pieces[0].featured = true;
  assert.equal((await request('/site',draft)).status,200);
  const published = await (await request('/site',null,false)).json();
  assert.equal(published.pieces[0].featured,true);
});

test('studio works under /admin/api and the old address forwards to the domain', async t=>{
  const {request} = await fixture(t);
  assert.equal((await request('/admin/api/studio',null,false)).status,401);
  assert.equal((await request('/admin/api/studio')).status,200);
  const go = path => worker.fetch(new Request('https://api.test.workers.dev'+path),{});
  for (const path of ['/','/admin','/admin/']) {
    const response = await go(path);
    assert.equal(response.status,302);
    assert.equal(response.headers.get('location'),'https://estefano.design/admin/');
  }
  const foreign = new Request('https://estefano.design/admin/api/login',{method:'POST',headers:{origin:'https://evil.test','content-type':'application/json'},body:'{}'});
  assert.equal((await worker.fetch(foreign,{})).status,403);
});
