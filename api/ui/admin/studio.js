if (location.hostname === 'sigmaone-eth.github.io') location.replace('https://estefano-portfolio-api.estefanogomez23.workers.dev/admin/');
const $ = selector => document.querySelector(selector);
const fields = $('#editor').elements;
const clip = $('video');
const notice = $('[role=status]');
const base = 'https://sigmaone-eth.github.io/estefano-portfolio/';
const resolve = path => path.startsWith('/') ? path : base + path;
let site, trail, index, previewUrl, archived = false, editing = false, busy = false;
function locked() {
  $('main').hidden = $('#logout').hidden = true;
  $('#login').hidden = false;
  $('#requests').replaceChildren();
  clip.pause();
}
async function api(path, data) {
  const options = !data ? {} : data instanceof Blob ?
    {method:'PUT',body:data} :
    {method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data)};
  const response = await fetch('/'+path,options);
  if (response.status === 401) locked();
  const result = await response.json();
  if (!response.ok) throw Error(result.error || 'Please try again.');
  return result;
}
async function run(fn, message='') {
  if (busy) return;
  busy = true;
  $('main').inert = true;
  notice.textContent = message;
  try { await fn(); }
  catch (error) { notice.textContent = error.message; }
  finally { busy = $('main').inert = false; }
}
function button(text, fn) {
  const b = document.createElement('button');
  b.type = 'button';
  b.textContent = text;
  b.onclick = fn;
  return b;
}
function tab(name) {
  notice.textContent = '';
  document.querySelectorAll('[data-tab]').forEach(b => {
    const active = b.dataset.tab === name;
    b.setAttribute('aria-current',active);
    $('#'+b.dataset.tab).hidden = !active;
  });
  if (name === 'work' && clip.src) clip.play().catch(()=>{});
  else clip.pause();
}
async function init() {
  const inbox = await api('inbox');
  site = await api('studio');
  trail = structuredClone(site.trail);
  $('#login').hidden = true;
  $('main').hidden = $('#logout').hidden = false;
  tab('work');
  edit(0);
  renderTrail();
  renderInbox(inbox);
}
$('#login').onsubmit = e => {
  e.preventDefault();
  run(async()=>{
    await api('login',{password:$('#login input').value});
    $('#login').reset();
    await init();
  },'Signing in…');
};
$('#logout').onclick = () => run(async()=>{await api('logout',{}); locked(); location.reload();});
document.querySelectorAll('[data-tab]').forEach(b=>b.onclick=()=>{
  tab(b.dataset.tab);
  if (b.dataset.tab==='inbox') refresh();
});
async function publish(changes) {
  const next = {...site,...changes};
  const {revision} = await api('site',next);
  site = {...next,revision};
}
function preview(file) {
  if (previewUrl) URL.revokeObjectURL(previewUrl);
  const piece = site.pieces[index];
  previewUrl = file ? URL.createObjectURL(file) : '';
  const src = previewUrl || piece?.video;
  $('.frame img').hidden = !!src || !piece;
  if (piece) $('.frame img').src = resolve(piece.img);
  clip.pause();
  clip.removeAttribute('src');
  clip.hidden = !src;
  if (src) {
    clip.src = src;
    clip.play().catch(()=>{});
  } else clip.load();
}
function edit(i) {
  notice.textContent = '';
  if (editing && !confirm('Discard the current piece edits?')) return;
  editing = false;
  index = i;
  $('#editor').reset();
  const piece = site.pieces[i] || {year:new Date().getFullYear(),kind:'Reel'};
  for (const key of ['title','kind','year','href','description']) fields[key].value = piece[key] || '';
  fields.clip.required = !piece.img;
  fields.position.replaceChildren();
  for (let n=0;n<Math.max(site.pieces.length,i+1);n++) fields.position.add(new Option(n+1,n));
  fields.position.value = i;
  preview();
  renderWork();
}
function renderWork() {
  const hidden = site.pieces.filter(p=>p.hidden).length;
  $('#work-count').textContent = (site.pieces.length-hidden)+' visible / '+hidden+' hidden';
  const selected = site.pieces[index];
  $('#visibility').hidden = !selected;
  $('#toggle-work').textContent = selected?.hidden ? 'Restore to portfolio' : 'Hide from portfolio';
  $('#editor .primary').textContent = selected?.hidden ? 'Save hidden piece' : 'Publish piece';
  $('#list').replaceChildren(...site.pieces.map((p,j)=>{
    const item = button('',()=>edit(j));
    const label = document.createElement('span');
    label.textContent = p.title;
    if (p.hidden) {
      const badge = document.createElement('strong');
      badge.textContent = 'Hidden';
      label.prepend(badge);
      item.classList.add('hidden-piece');
    }
    item.append(label);
    const img = new Image();
    img.alt = '';
    img.src = resolve(p.img);
    item.prepend(img);
    item.setAttribute('aria-current',index===j);
    return item;
  }));
}
// Publish only visibility, leaving any pending form and trail edits intact.
$('#toggle-work').onclick = ()=>run(async()=>{
  const pieces = site.pieces.slice();
  const hidden = !pieces[index].hidden;
  pieces[index] = {...pieces[index],hidden};
  await publish({pieces});
  renderWork();
  notice.textContent = hidden ? 'Piece hidden from the portfolio.' : 'Piece restored to the portfolio.';
},'Updating visibility...');
$('#add').onclick = ()=>edit(site.pieces.length);
fields.clip.onchange = ()=>preview(fields.clip.files[0]);
$('#editor').oninput = ()=>{editing=true;notice.textContent='';};
async function jpeg(source,w,h,max) {
  const scale = Math.min(1,max/Math.max(w,h));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(w*scale);
  canvas.height = Math.round(h*scale);
  canvas.getContext('2d').drawImage(source,0,0,canvas.width,canvas.height);
  const blob = await new Promise(resolve=>canvas.toBlob(resolve,'image/jpeg',0.87));
  if (!blob) throw Error('Could not create a cover.');
  return blob;
}
$('#editor').onsubmit = e=>{
  e.preventDefault();
  run(async()=>{
    const piece = {...site.pieces[index]};
    for (const key of ['title','kind','year','href','description']) piece[key] = fields[key].value.trim();
    if (!piece.title || !piece.kind || (piece.href && !/^https:\/\/(www\.)?instagram\.com\//i.test(piece.href))) throw Error('Check the title, format and Instagram link.');
    const file = fields.clip.files[0];
    if (file) {
      if (file.size>20*1024*1024 || file.type!=='video/mp4') throw Error('Choose a web-ready MP4 under 20 MB.');
      if (clip.readyState<2) throw Error('Wait for the preview or choose a playable H.264 MP4.');
      clip.pause();
      if (clip.currentTime!==0) await new Promise((resolve,reject)=>{
        clip.onseeked = resolve;
        clip.onerror = ()=>reject(Error('Could not read the first frame.'));
        clip.currentTime = 0;
      });
      const poster = await jpeg(clip,clip.videoWidth,clip.videoHeight,1080);
      piece.video = (await api('upload',file)).url;
      piece.img = (await api('upload',poster)).url;
    }
    const pieces = site.pieces.slice();
    const position = Number(fields.position.value);
    pieces.splice(index,1);
    pieces.splice(position,0,piece);
    await publish({pieces});
    editing = false;
    edit(position);
    notice.textContent = piece.hidden ? 'Saved. This piece is still hidden.' : 'Piece published.';
  },'Publishing piece…');
};
function renderTrail() {
  const hidden = trail.filter(item=>item.hidden).length;
  const changed = JSON.stringify(trail) !== JSON.stringify(site.trail);
  $('#trail-count').textContent = (trail.length-hidden)+' visible / '+hidden+' hidden'+(changed?' | Unpublished changes':'');
  if (changed) notice.textContent = '';
  $('#thumbs').replaceChildren(...trail.map((item,i)=>{
    const {url} = item;
    const fig = document.createElement('figure');
    fig.classList.toggle('is-hidden',item.hidden);
    const img = new Image();
    img.src = url.startsWith('blob:') ? url : resolve(url);
    img.alt = 'Trail image '+(i+1);
    const controls = document.createElement('div');
    function move(delta) {
      const j = i+delta;
      if (j<0 || j>=trail.length) return;
      [trail[i],trail[j]] = [trail[j],trail[i]];
      renderTrail();
    }
    const prev = button('←',()=>move(-1)), next = button('→',()=>move(1));
    prev.disabled = i===0;
    next.disabled = i===trail.length-1;
    const toggle = button(item.hidden?'Restore':'Hide',()=>{
      item.hidden = !item.hidden;
      renderTrail();
      $('#thumbs').children[i].querySelector('.toggle').focus({preventScroll:true});
    });
    toggle.className = 'toggle';
    toggle.setAttribute('aria-label',toggle.textContent+' image '+(i+1));
    controls.append(prev,next,button('Remove',()=>{
      if (!confirm('Remove this image from the editor? Choose Hide instead to keep it for later.')) return;
      if (url.startsWith('blob:')) URL.revokeObjectURL(url);
      trail.splice(i,1);
      renderTrail();
    }));
    fig.append(img,toggle,controls);
    if (item.hidden) {
      const badge = document.createElement('span');
      badge.textContent = 'Hidden';
      fig.append(badge);
    }
    return fig;
  }));
}
$('#photos').onchange = ()=>run(async()=>{
  const files = [...$('#photos').files];
  $('#photos').value = '';
  if (files.length+trail.length>30) throw Error('Keep up to 30 trail images.');
  for (const file of files) {
    const img = await createImageBitmap(file);
    const blob = await jpeg(img,img.width,img.height,640);
    img.close();
    trail.push({url:URL.createObjectURL(blob),hidden:false});
    renderTrail();
  }
  notice.textContent = 'Publish the trail to save these photos.';
});
$('#publish').onclick = ()=>run(async()=>{
  const saved = [];
  for (const {url,hidden} of trail) {
    const src = url.startsWith('blob:') ? (await api('upload',await (await fetch(url)).blob())).url : url;
    saved.push({url:src,hidden});
  }
  await publish({trail:saved});
  for (const {url} of trail) if (url.startsWith('blob:')) URL.revokeObjectURL(url);
  trail = structuredClone(saved);
  renderTrail();
  notice.textContent = 'Portrait trail published.';
},'Publishing trail…');
function renderInbox(rows) {
  const unread = rows.filter(r=>r.state==='New').length;
  $('[data-tab=inbox]').textContent = 'Inquiries'+(unread?' ('+unread+')':'');
  const list = $('#requests');
  list.replaceChildren();
  for (const row of rows.filter(r=>(r.state==='Archived')===archived)) {
    const card = document.createElement('article');
    const title = document.createElement('h2');
    title.textContent = row.name;
    const message = document.createElement('p');
    message.textContent = (row.date?'Preferred date · '+row.date+'\n\n':'')+row.message;
    const reply = document.createElement('a');
    reply.href = 'mailto:'+encodeURIComponent(row.email).replace('%40','@')+'?subject=Project%20inquiry';
    reply.textContent = 'Reply to '+row.email+' ↗';
    const state = status=>run(async()=>{
      await api('inbox',{id:row.id,state:status});
      renderInbox(await api('inbox'));
    });
    card.append(row.state+' · '+new Date(row.created).toLocaleString(),title,message,reply);
    if (!archived) card.append(button(row.state==='New'?'Mark read':'Mark unread',()=>state(row.state==='New'?'Read':'New')));
    card.append(button(archived?'Restore':'Archive',()=>state(archived?'Read':'Archived')));
    list.append(card);
  }
  if (!list.children.length) list.textContent = archived?'No archived inquiries.':'No inquiries yet.';
}
function refresh() { run(async()=>renderInbox(await api('inbox'))); }
$('#archived').onclick = ()=>{
  archived = !archived;
  $('#archived').textContent = archived?'Show inbox':'Show archived';
  refresh();
};
$('#refresh').onclick = refresh;
setInterval(()=>{ if (!document.hidden && !$('#inbox').hidden && !$('main').hidden) refresh(); },60000);
run(async()=>{
  try { await init(); }
  catch (error) { if (error.message !== 'Sign in again.') throw error; }
});
