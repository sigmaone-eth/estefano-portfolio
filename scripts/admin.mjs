import { createServer } from 'node:http';
import { createReadStream } from 'node:fs';
import { readFile, writeFile, rename, stat, mkdir, mkdtemp, rm } from 'node:fs/promises';
import { randomUUID } from 'node:crypto';
import { tmpdir } from 'node:os';
import { join, extname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';

const root = fileURLToPath(new URL('../', import.meta.url));
const host = '127.0.0.1';
const port = Number(process.env.PORT || 5173);
const origin = 'http://' + host + ':' + port;
const prefix = 'window.portfolioPieces = ';
const catalog = join(root, 'pieces.js');
const limit = 150 * 1024 ** 2;
const run = promisify(execFile);
let busy = false;

async function encode(file) {
  const dir = await mkdtemp(join(tmpdir(), 'portfolio-'));
  const id = randomUUID();
  const video = 'assets/work/' + id + '.mp4';
  const img = 'assets/work/' + id + '.jpg';
  try {
    await writeFile(join(dir, 'input'), new Uint8Array(await file.arrayBuffer()));
    const ffmpeg = args => run('ffmpeg', ['-nostdin', '-v', 'error', ...args],
      { cwd: dir, timeout: 180000, windowsHide: true });
    await ffmpeg(['-protocol_whitelist','file','-format_whitelist','mov,matroska,webm',
      '-i','input','-map','0:v:0','-an','-map_metadata','-1',
      '-vf',"setpts=PTS-STARTPTS,fps=30,scale=w='min(1080,iw)':h='min(1440,ih)':force_original_aspect_ratio=decrease:force_divisible_by=2,setsar=1",
      '-c:v','libx264','-pix_fmt','yuv420p','-preset','fast','-crf','21','-bf','0',
      '-g','60','-movflags','+faststart','-use_editlist','0','loop.mp4']);
    if ((await stat(join(dir, 'loop.mp4'))).size > 40 * 1024 ** 2)
      throw new Error('Too long');
    await ffmpeg(['-i','loop.mp4','-frames:v','1','-q:v','3','cover.jpg']);
    await mkdir(join(root, 'assets/work'), { recursive: true });
    await rename(join(dir, 'loop.mp4'), join(root, video));
    await rename(join(dir, 'cover.jpg'), join(root, img));
    return { video, img };
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}

async function save(req, res) {
  if (req.headers.origin !== origin || req.headers['x-portfolio'] !== 'local')
    return res.writeHead(403).end('Local editor only.');
  if (busy) return res.writeHead(409).end('Another clip is being saved.');
  if (!(Number(req.headers['content-length']) <= limit + 65536))
    return res.writeHead(413).end('Choose a file under 150 MB.');
  busy = true;
  try {
    const form = await new Request(origin, { method: 'POST', headers: req.headers,
      body: req, duplex: 'half' }).formData();
    const source = await readFile(catalog, 'utf8');
    const pieces = JSON.parse(source.trim().slice(prefix.length, -1));
    if (form.get('revision') !== JSON.stringify(pieces))
      return res.writeHead(409).end('The collection changed. Reload before editing.');
    const index = Number(form.get('index'));
    const position = Number(form.get('position')) - 1;
    const piece = { ...pieces[index] };
    if (form.get('featured') === 'large') piece.featured = true;
    else delete piece.featured;
    for (const key of ['title','year','kind','href','description']) {
      piece[key] = String(form.get(key) || '').trim();
    }
    const clip = form.get('clip');
    if (!Number.isInteger(index) || index < 0 || index > pieces.length ||
        !Number.isInteger(position) || position < 0 || position > pieces.length - (index < pieces.length ? 1 : 0) ||
        !piece.title || piece.title.length > 80 || !piece.kind || piece.kind.length > 32 ||
        !/^\d{4}$/.test(piece.year) || piece.description.length > 800 ||
        (piece.href && !/^https:\/\/(www\.)?instagram\.com\/[^\s]+$/i.test(piece.href)) ||
        (!piece.img && !clip?.size))
      return res.writeHead(400).end('Check the fields and add a clip for new work.');
    if (clip?.size) {
      try { Object.assign(piece, await encode(clip)); }
      catch (error) {
        console.error(error.message);
        return res.writeHead(422).end(error.code === 'ENOENT' ? 'Check your FFmpeg installation.' :
          'Could not encode this file. Try a shorter MP4, MOV or WebM. Encoded limit is 40 MB.');
      }
    }
    pieces.splice(index, 1);
    pieces.splice(position, 0, piece);
    const temp = catalog + '.local';
    await writeFile(temp, prefix + JSON.stringify(pieces, null, 2) + ';\n');
    await rename(temp, catalog);
    res.end(JSON.stringify(pieces));
  } finally { busy = false; }
}

const types = { '.js':'text/javascript', '.html':'text/html', '.css':'text/css',
  '.webp':'image/webp', '.jpg':'image/jpeg', '.png':'image/png', '.mp4':'video/mp4' };
createServer(async (req,res) => {
  res.setHeader('Cache-Control','no-store');
  res.setHeader('X-Frame-Options','DENY');
  res.setHeader('Cross-Origin-Resource-Policy','same-origin');
  if (req.headers.host !== host + ':' + port) return res.writeHead(403).end();
  try {
    const path = new URL(req.url, origin).pathname;
    if (path === '/save' && req.method === 'POST') return await save(req,res);
    const name = path === '/' ? 'index.html' : path === '/admin' ? 'admin.html' : path.slice(1);
    if (!/^((index|directions)\.html|admin\.(html|css|js)|styles\.css|(main|site|pieces|loops)\.js|vendor\/[\w.-]+\.js|assets\/(img|work)\/[\w-]+\.(jpg|png|webp|mp4))$/.test(name))
      return res.writeHead(404).end();
    const file = join(root,name);
    const { size } = await stat(file);
    const range = /^bytes=(\d+)-(\d*)$/.exec(req.headers.range || '');
    const start = range ? +range[1] : 0;
    const end = range?.[2] ? Math.min(+range[2],size-1) : size-1;
    if (start > end) return res.writeHead(416).end();
    if (range) res.setHeader('Content-Range', 'bytes ' + start + '-' + end + '/' + size);
    res.writeHead(range ? 206 : 200, { 'Content-Type': types[extname(file)] + (name.endsWith('.html') ? '; charset=utf-8' : ''),
      'Accept-Ranges':'bytes','Content-Length':end-start+1 });
    const stream = createReadStream(file,{start,end});
    res.on('close', () => stream.destroy());
    stream.on('error', () => res.destroy()).pipe(res);
  } catch (error) {
    console.error(error.message);
    if (!res.headersSent) res.writeHead(400).end('Could not complete request.');
  }
}).listen(port,host, () => console.log('Portfolio editor ' + origin + '/admin'));
