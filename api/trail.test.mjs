import {test} from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync} from 'node:fs';
import worker from './worker.mjs';

test('trail visibility survives edits and reloads without changing the public format', async () => {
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
  db.close();
});
