const form = document.querySelector('form');
const fields = form.elements;
const nav = document.querySelector('nav');
const statusLine = document.querySelector('[role=status]');
const video = document.querySelector('video');
const image = document.querySelector('.preview img');
const add = document.querySelector('#add');
let pieces = window.portfolioPieces;
let current, url, dirty = false;
function preview(src, poster) {
  if (url) URL.revokeObjectURL(url);
  url = src?.startsWith('blob:') ? src : null;
  video.pause();
  video.hidden = !src;
  image.hidden = !!src || !poster;
  if (poster) image.src = poster;
  video.removeAttribute('src');
  video.removeAttribute('poster');
  if (src) {
    if (poster) video.poster = poster;
    video.src = src;
    video.play().catch(() => {});
  } else video.load();
}
function edit(index) {
  if (dirty && !confirm('Discard your unsaved edits?')) return;
  dirty = false;
  current = index;
  form.reset();
  statusLine.textContent = '';
  const piece = pieces[index] || { year: new Date().getFullYear(), kind: 'Reel' };
  for (const key of ['title','kind','year','description','href']) fields[key].value = piece[key] || '';
  fields.featured.value = piece.featured ? 'large' : 'auto';
  fields.clip.required = !piece.img;
  fields.position.replaceChildren();
  for (let i=1; i<=Math.max(pieces.length, index+1); i++) fields.position.add(new Option(i,i));
  fields.position.value = index+1;
  preview(piece.video, piece.img);
  nav.replaceChildren();
  pieces.forEach((item, i) => {
    const button = document.createElement('button');
    const thumb = new Image();
    thumb.alt = '';
    thumb.src = item.img;
    button.append(thumb, item.title);
    button.setAttribute('aria-current', i === index);
    button.onclick = () => edit(i);
    nav.append(button);
  });
}
add.onclick = () => edit(pieces.length);
form.oninput = () => { dirty = true; statusLine.textContent = ''; };
fields.clip.onchange = () => {
  const file = fields.clip.files[0];
  if (file) preview(URL.createObjectURL(file));
  else preview(pieces[current]?.video, pieces[current]?.img);
};
form.onsubmit = async event => {
  event.preventDefault();
  const data = new FormData(form);
  if (data.get('clip').size > 150 * 1024 ** 2) {
    statusLine.textContent = 'Choose a file under 150 MB.';
    return;
  }
  data.set('revision', JSON.stringify(pieces));
  data.set('index', current);
  statusLine.textContent = data.get('clip').size ? 'Preparing the loop and cover…' : 'Saving…';
  form.querySelector('fieldset').disabled = add.disabled = nav.inert = true;
  try {
    const response = await fetch('/save', { method:'POST', headers:{ 'X-Portfolio':'local' }, body:data });
    if (!response.ok) throw new Error(await response.text());
    pieces = await response.json();
    dirty = false;
    edit(Number(data.get('position'))-1);
    statusLine.textContent = 'Saved locally. Refresh the portfolio to see your changes.';
  } catch (error) {
    statusLine.textContent = error.message;
  } finally {
    form.querySelector('fieldset').disabled = add.disabled = nav.inert = false;
  }
};
if (location.hostname === '127.0.0.1') edit(0);
else location.replace('./admin/');
