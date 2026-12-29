const $ = selector => document.querySelector(selector);
const fields = $('#editor').elements;
const clip = $('video');
const notice = $('[role=status]');
const base = 'https://estefano.design/';
const backend = '/admin/api';
const resolve = path => path.startsWith('blob:') ? path : path.startsWith('/') ? backend + path : base + path;
let site, work, trail, index, previewUrl, archived = false, editing = false, busy = false;
function locked() {
  $('main').hidden = $('#logout').hidden = true;
  $('#login').hidden = false;
  $('#requests').replaceChildren();
  $('#stats').replaceChildren();
  clip.pause();
}
async function api(path, data) {
  const options = !data ? {} : data instanceof Blob ?
    {method:'PUT',body:data} :
    {method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data)};
  const response = await fetch(backend+'/'+path,options);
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
  work = structuredClone(site.pieces);
  editing = false;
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
function hasDrafts() {
  return site && work && trail && (workChanged() || JSON.stringify(trail)!==JSON.stringify(site.trail));
}
window.addEventListener('beforeunload',event=>{
  if (!hasDrafts()) return;
  event.preventDefault();
  event.returnValue = true;
});
$('#logout').onclick = () => {
  if (hasDrafts() && !confirm('Discard unpublished changes and sign out?')) return;
  run(async()=>{await api('logout',{}); site = null; locked(); location.reload();});
};
document.querySelectorAll('[data-tab]').forEach(b=>b.onclick=()=>{
  tab(b.dataset.tab);
  if (b.dataset.tab==='inbox') refresh();
  if (b.dataset.tab==='analytics') loadStats();
});
async function publish(changes) {
  const next = {...site,...changes};
  const {revision} = await api('site',next);
  site = {...next,revision};
}
function preview(file) {
  if (previewUrl) URL.revokeObjectURL(previewUrl);
  const piece = work[index];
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
  const piece = work[i] || {year:new Date().getFullYear(),kind:'Reel'};
  for (const key of ['title','kind','year','href','description']) fields[key].value = piece[key] || '';
  fields.featured.value = piece.featured ? 'large' : 'auto';
  fields.section.value = piece.section || '';
  fields.sound.checked = !!piece.sound;
  $('#hd-note').textContent = (piece.videoHd ? 'This piece has a full-screen video. ' : 'Without one, full screen uses the gallery video. ')+'Up to 20 MB. Replacing the gallery video removes the old full-screen one.';
  fields.clip.required = !piece.img;
  fields.position.replaceChildren();
  for (let n=0;n<Math.max(work.length,i+1);n++) fields.position.add(new Option(n+1,n));
  fields.position.value = i;
  preview();
  renderWork();
}
// Existing pieces may omit the hidden flag. Treat false and missing alike.
function visibility(key,value) {
  return key==='hidden' && value===false ? undefined : value;
}
function workChanged() {
  return editing || JSON.stringify(work,visibility) !== JSON.stringify(site.pieces,visibility);
}
function updateWorkStatus() {
  const changed = workChanged();
  $('#publish-work').disabled = !changed;
  $('#keep').disabled = !editing;
  const hidden = work.filter(p=>p.hidden).length;
  $('#work-count').textContent = (work.length-hidden)+' visible / '+hidden+' hidden'+(changed?' | Unpublished changes':'');
}
function renderWork() {
  updateWorkStatus();
  const selected = work[index];
  $('#visibility').hidden = !selected;
  $('#toggle-work').textContent = selected?.hidden ? 'Restore to portfolio' : 'Hide from portfolio';
  $('#list').replaceChildren(...work.map((p,j)=>{
    const item = button('',()=>edit(j));
    const label = document.createElement('span');
    label.textContent = p.title + (p.featured ? ' · Featured' : '');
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
$('#toggle-work').onclick = ()=>{
  work[index].hidden = !work[index].hidden;
  renderWork();
  notice.textContent = '';
};
$('#add').onclick = ()=>edit(work.length);
fields.clip.onchange = ()=>preview(fields.clip.files[0]);
$('#editor').oninput = ()=>{editing=true;notice.textContent='';updateWorkStatus();};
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
async function keepEdits() {
  const piece = {...work[index]};
  if (fields.featured.value === 'large') piece.featured = true;
  else delete piece.featured;
  for (const key of ['title','kind','year','href','description']) piece[key] = fields[key].value.trim();
  if (fields.section.value) piece.section = fields.section.value;
  else delete piece.section;
  if (fields.sound.checked) piece.sound = true;
  else delete piece.sound;
  if (!piece.title || !piece.kind || (piece.href && !/^https:\/\/\S+$/i.test(piece.href))) throw Error('Check the title, format and link. Links start with https://');
  const file = fields.clip.files[0], full = fields.clipHd.files[0];
  for (const f of [file,full]) if (f && (f.size>20*1024*1024 || f.type!=='video/mp4')) throw Error('Choose a web-ready MP4 under 20 MB.');
  if (full && !file && !piece.video) throw Error('Add a gallery video before the full-screen one.');
  if (full) await playable(full);
  if (file) {
    if (clip.readyState<2) throw Error('Wait for the preview or choose a playable H.264 MP4.');
    clip.pause();
    if (clip.currentTime!==0) await new Promise((resolve,reject)=>{
      clip.onseeked = resolve;
      clip.onerror = ()=>reject(Error('Could not read the first frame.'));
      clip.currentTime = 0;
    });
    const poster = await jpeg(clip,clip.videoWidth,clip.videoHeight,1080);
    releaseMedia(piece);
    piece.video = URL.createObjectURL(file);
    piece.img = URL.createObjectURL(poster);
    delete piece.videoHd;
    delete piece.placeholder;
    // Widescreen clips get a widescreen viewer.
    if (clip.videoWidth/clip.videoHeight>1.5) piece.studyVideo = true;
    else delete piece.studyVideo;
  }
  if (full) {
    if (piece.videoHd?.startsWith('blob:')) URL.revokeObjectURL(piece.videoHd);
    piece.videoHd = URL.createObjectURL(full);
  }
  const position = Number(fields.position.value);
  work.splice(index,1);
  work.splice(position,0,piece);
  editing = false;
  edit(position);
}
async function playable(file) {
  const probe = document.createElement('video');
  const url = URL.createObjectURL(file);
  try {
    await new Promise((resolve,reject)=>{
      probe.onloadeddata = resolve;
      probe.onerror = ()=>reject(Error('The full-screen video cannot play. Export it as H.264 MP4.'));
      probe.muted = true;
      probe.preload = 'auto';
      probe.src = url;
    });
  } finally { probe.removeAttribute('src'); URL.revokeObjectURL(url); }
}
function releaseMedia(piece) {
  for (const url of [piece.img,piece.video,piece.videoHd]) if (url?.startsWith('blob:')) URL.revokeObjectURL(url);
}
$('#keep').onclick = ()=>{
  if (!$('#editor').reportValidity()) return;
  run(async()=>{
    await keepEdits();
    notice.textContent = 'Edits kept in this tab. Select Publish work to go live.';
  });
};
async function uploadDraft(url) {
  if (!url.startsWith('blob:')) return url;
  const blob = await (await fetch(url)).blob();
  return (await api('upload',blob)).url;
}
$('#editor').onsubmit = e=>e.preventDefault();
$('#publish-work').onclick = ()=>{
  if (editing && !$('#editor').reportValidity()) return;
  if (!workChanged()) return;
  run(async()=>{
    if (editing) await keepEdits();
    const pieces = structuredClone(work);
    for (const piece of pieces) {
      if (piece.video) piece.video = await uploadDraft(piece.video);
      if (piece.videoHd) piece.videoHd = await uploadDraft(piece.videoHd);
      piece.img = await uploadDraft(piece.img);
    }
    await publish({pieces});
    work.forEach(releaseMedia);
    work = structuredClone(site.pieces);
    edit(index);
    notice.textContent = 'Work published.';
  },'Publishing work...');
};
function renderTrail() {
  const hidden = trail.filter(item=>item.hidden).length;
  const changed = JSON.stringify(trail) !== JSON.stringify(site.trail);
  $('#publish').disabled = !changed;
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
    const src = await uploadDraft(url);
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
let statDays = 7;
function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}
const count = n => n.toLocaleString('en-US');
const plural = (n, word) => count(n)+' '+word+(n===1?'':'s');
const day = date => new Date(date+'T00:00:00Z').toLocaleDateString('en-US',{month:'short',day:'numeric',timeZone:'UTC'});
function dayChart(days) {
  // Round the axis up to an even 2–10, 20–100, 200–1000… so the middle line is a whole number.
  const peak = Math.max(...days.map(d=>d.visits));
  let unit = 2;
  while (unit*5<peak) unit *= 10;
  const top = Math.max(1,Math.ceil(peak/unit))*unit;
  const chart = el('div','chart');
  const plot = el('div','plot');
  const tip = el('div','tip');
  tip.hidden = true;
  for (const value of [top,top/2,0]) {
    const line = el('span','grid',count(value));
    line.style.bottom = value/top*100+'%';
    plot.append(line);
  }
  const columns = el('div','columns');
  columns.setAttribute('role','img');
  columns.setAttribute('aria-label','Visits per day, '+day(days[0].date)+' to '+day(days.at(-1).date)+'. The busiest day had '+plural(peak,'visit')+'. Every number is in the table below.');
  for (const d of days) {
    const slot = el('span','slot');
    const column = el('i');
    column.style.height = d.visits/top*100+'%';
    slot.append(column);
    slot.onpointerenter = slot.onpointerdown = ()=>{
      tip.replaceChildren(el('b','',plural(d.visits,'visit')),day(d.date)+' · '+plural(d.views,'page view'));
      tip.hidden = false;
      const x = slot.offsetLeft+slot.offsetWidth/2, half = tip.offsetWidth/2;
      tip.style.left = Math.max(half,Math.min(columns.offsetWidth-half,x))+'px';
    };
    columns.append(slot);
  }
  columns.onpointerleave = ()=>{ tip.hidden = true; };
  columns.append(tip);
  plot.append(columns);
  const axis = el('div','axis');
  const step = days.length>7 ? Math.ceil((days.length-1)/4) : 1;
  days.forEach((d,i)=>{
    if ((days.length-1-i)%step) return;
    const label = el('span','',day(d.date));
    if (i===days.length-1 && days.length>7) label.className = 'last';
    else label.style.left = (i+.5)/days.length*100+'%';
    axis.append(label);
  });
  chart.append(plot,axis);
  return chart;
}
function dayTable(days) {
  const details = el('details');
  const table = el('table');
  const row = (tag,cells)=>{
    const tr = el('tr');
    tr.append(...cells.map(text=>el(tag,'',text)));
    return tr;
  };
  table.append(row('th',['Day','Visits','Page views']),...days.toReversed().map(d=>row('td',[day(d.date),count(d.visits),count(d.views)])));
  details.append(el('summary','','Show the numbers'),table);
  return details;
}
function ranking(title, rows, label = name=>name) {
  const block = el('div','ranking');
  block.append(el('h2','',title));
  const max = Math.max(...rows.map(r=>r.visits));
  for (const r of rows) {
    const line = el('div','rank');
    const bar = el('i');
    bar.style.width = r.visits/max*100+'%';
    line.append(el('span','',label(r.name)),el('b','',count(r.visits)),bar);
    block.append(line);
  }
  if (!rows.length) block.append(el('p','','No visits yet.'));
  return block;
}
const regions = new Intl.DisplayNames('en',{type:'region'});
function country(code) {
  try { return /^[A-Z]{2}$/.test(code) ? regions.of(code) : code; }
  catch { return code; }
}
function renderStats(data) {
  const box = $('#stats');
  if (!data.configured) {
    box.replaceChildren(el('p','','Analytics needs a read-only Cloudflare token before it can show visits. The steps are in the project README, under Analytics.'));
    return;
  }
  const tiles = el('div','tiles');
  for (const [label,value] of [['Visits',data.visits],['Page views',data.views],['Inquiries',data.inquiries]]) {
    const tile = el('div','tile');
    tile.append(el('span','',label),el('b','',count(value)));
    tiles.append(tile);
  }
  const lists = el('div','rankings');
  lists.append(
    ranking('Where visits come from',data.referrers),
    ranking('Countries',data.countries,country),
    ranking('Devices',data.devices,name=>name[0].toUpperCase()+name.slice(1))
  );
  box.replaceChildren(tiles,el('h2','','Visits per day'),dayChart(data.days),dayTable(data.days),lists,
    el('small','','From Cloudflare Web Analytics, for estefano.design only. Visitors who block analytics are not counted. Days start at 00:00 UTC (7 pm in Ecuador).'));
}
function loadStats() {
  run(async()=>{
    const data = await api('analytics?days='+statDays);
    renderStats(data);
    notice.textContent = '';
  },'Loading analytics…');
}
document.querySelectorAll('[data-days]').forEach(b=>b.onclick=()=>{
  statDays = +b.dataset.days;
  document.querySelectorAll('[data-days]').forEach(other=>other.setAttribute('aria-pressed',other===b));
  loadStats();
});
run(async()=>{
  try { await init(); }
  catch (error) { if (error.message !== 'Sign in again.') throw error; }
});
