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
  return {request,studio,publicTrail,env};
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

test('analytics stays private, fills empty days and reports failures', async t=>{
  const {request,env} = await fixture(t);
  assert.equal((await request('/admin/api/analytics',null,false)).status,401);
  assert.deepEqual(await (await request('/admin/api/analytics')).json(),{configured:false});
  Object.assign(env,{CF_ANALYTICS_TOKEN:'token',CF_ACCOUNT_ID:'account',SITE_HOSTS:'estefano.design,www.estefano.design'});
  const today = new Date().toISOString().slice(0,10);
  const group = (visits,dimensions) => ({count:visits*2,sum:{visits},dimensions});
  let sent, status = 200;
  t.mock.method(globalThis,'fetch',async(url,options)=>{
    sent = JSON.parse(options.body).variables;
    return Response.json({data:{viewer:{accounts:[{total:[group(5)],days:[group(5,{date:today})],
      referrers:[group(3,{refererHost:'instagram.com'}),group(2,{refererHost:''}),group(0,{refererHost:'estefano.design'})],
      countries:[group(5,{countryName:'EC'})],devices:[group(5,{deviceType:'mobile'})]}]}}},{status});
  });
  const data = await (await request('/admin/api/analytics?days=30')).json();
  assert.equal(data.days.length,30);
  assert.deepEqual(data.days.at(-1),{date:today,visits:5,views:10});
  assert.equal(data.days[0].visits,0);
  assert.deepEqual([data.visits,data.views,data.inquiries],[5,10,0]);
  assert.deepEqual(data.referrers,[{name:'instagram.com',visits:3},{name:'Direct or unknown',visits:2}]);
  assert.deepEqual(sent.filter.AND[1].requestHost_in,['estefano.design','www.estefano.design']);
  assert.equal((await (await request('/admin/api/analytics?days=999')).json()).days.length,7);
  status = 500;
  assert.equal((await request('/admin/api/analytics')).status,502);
});

test('pieces accept sections, website links, sound and full-screen video', async t=>{
  const {request,studio} = await fixture(t);
  const save = async change=>{
    const draft = await studio();
    Object.assign(draft.pieces[0],change);
    return (await request('/site',draft)).status;
  };
  const good = {section:'Web development',href:'https://nooreuniverse.com/',sound:true,studyVideo:true,
    img:'assets/work/noore-studios-hd.jpg',video:'assets/work/noore-studios-grid.mp4',videoHd:'/media/12345678-1234-1234-1234-123456789abc.mp4'};
  assert.equal(await save(good),200);
  const [piece] = (await (await request('/site',null,false)).json()).pieces;
  for (const key in good) assert.equal(piece[key],good[key]);
  for (const bad of [{section:'Other'},{href:'javascript:alert(1)'},{href:'http://example.com'},{href:'https://a b.com'},{sound:'yes'},
    {videoHd:'https://example.com/a.mp4'},{videoHd:'assets/work/../x.mp4'},{video:'',videoHd:good.videoHd},{img:'assets/work/a.mp4'}])
    assert.equal(await save(bad),400,JSON.stringify(bad));
});
