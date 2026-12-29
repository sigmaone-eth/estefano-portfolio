const publicOrigins = ['https://estefano.design','https://www.estefano.design','https://sigmaone-eth.github.io'];
const encoder = new TextEncoder();
async function digest(text) {
  const bytes = await crypto.subtle.digest('SHA-256', encoder.encode(text));
  return [...new Uint8Array(bytes)].map(b => b.toString(16).padStart(2,'0')).join('');
}
const mediaPath = /^\/media\/[0-9a-f-]{36}\.(jpg|mp4)$/;
// Files published with the site itself.
const siteFile = /^assets\/work\/[\w-]+\.(jpg|mp4)$/;
const sections = ['Web development','Visuals','Audio reactive','Hand tracking','Interactive','Live exhibitions'];
function webLink(value) {
  if (typeof value !== 'string' || value.length > 300 || /\s/.test(value)) return false;
  try { return new URL(value).protocol === 'https:'; } catch { return false; }
}
function validSite({pieces, trail}) {
  const file = (value,type) => typeof value === 'string' && value.endsWith(type) && (siteFile.test(value) || mediaPath.test(value));
  const image = value => file(value,'.jpg');
  const flag = value => value === undefined || typeof value === 'boolean';
  return Array.isArray(trail) && trail.length <= 30 && trail.every(item => image(item?.url) && typeof item.hidden === 'boolean')
    && Array.isArray(pieces) && pieces.length >= 3 && pieces.length <= 60
    && pieces.every(p => [p.hidden,p.featured,p.sound,p.studyVideo,p.placeholder].every(flag)
      && image(p.img) && (!p.video || file(p.video,'.mp4')) && (!p.videoHd || p.video && file(p.videoHd,'.mp4'))
      && (!p.section || sections.includes(p.section))
      && typeof p.title === 'string' && p.title.trim() && p.title.length <= 80
      && typeof p.kind === 'string' && p.kind.trim() && p.kind.length <= 32
      && /^\d{4}$/.test(p.year) && (!p.description || typeof p.description === 'string' && p.description.length <= 800)
      && (!p.href || webLink(p.href)));
}
// Cloudflare Web Analytics, read through the GraphQL API. Days are UTC.
const analyticsQuery = `query($account: string!, $filter: AccountRumPageloadEventsAdaptiveGroupsFilter_InputObject!) {
  viewer { accounts(filter: { accountTag: $account }) {
    total: rumPageloadEventsAdaptiveGroups(filter: $filter, limit: 1) { count sum { visits } }
    days: rumPageloadEventsAdaptiveGroups(filter: $filter, limit: 100, orderBy: [date_ASC]) { count sum { visits } dimensions { date } }
    referrers: rumPageloadEventsAdaptiveGroups(filter: $filter, limit: 8, orderBy: [sum_visits_DESC]) { sum { visits } dimensions { refererHost } }
    countries: rumPageloadEventsAdaptiveGroups(filter: $filter, limit: 8, orderBy: [sum_visits_DESC]) { sum { visits } dimensions { countryName } }
    devices: rumPageloadEventsAdaptiveGroups(filter: $filter, limit: 5, orderBy: [sum_visits_DESC]) { sum { visits } dimensions { deviceType } }
  } }
}`;
async function readAnalytics(env, days, now) {
  const midnight = new Date(now).setUTCHours(0,0,0,0);
  const start = midnight - (days-1)*86400000;
  const response = await fetch('https://api.cloudflare.com/client/v4/graphql',{
    method:'POST',headers:{authorization:'Bearer '+env.CF_ANALYTICS_TOKEN,'content-type':'application/json'},
    body:JSON.stringify({query:analyticsQuery,variables:{account:env.CF_ACCOUNT_ID,filter:{AND:[
      {datetime_geq:new Date(start).toISOString(),datetime_leq:new Date(now).toISOString()},
      {requestHost_in:env.SITE_HOSTS.split(',')}
    ]}}})
  });
  const result = await response.json().catch(()=>null);
  const data = result?.data?.viewer?.accounts?.[0];
  if (!response.ok || !data || result.errors?.length) {
    console.log('analytics', response.status, JSON.stringify(result?.errors ?? null).slice(0,500));
    return null;
  }
  const visits = group => group?.sum?.visits ?? 0;
  const list = (groups,key,blank) => groups.map(g=>({name:g.dimensions[key] || blank,visits:visits(g)})).filter(g=>g.visits);
  const found = new Map(data.days.map(g=>[g.dimensions.date,g]));
  return {
    start, visits:visits(data.total[0]), views:data.total[0]?.count ?? 0,
    days:Array.from({length:days},(_,i)=>{
      const date = new Date(start+i*86400000).toISOString().slice(0,10);
      return {date,visits:visits(found.get(date)),views:found.get(date)?.count ?? 0};
    }),
    referrers:list(data.referrers,'refererHost','Direct or unknown'),
    countries:list(data.countries,'countryName','Unknown'),
    devices:list(data.devices,'deviceType','Unknown')
  };
}
export default {
  async fetch(req, env) {
    const {pathname, hostname, origin, searchParams} = new URL(req.url);
    // The studio lives at estefano.design/admin/ and calls this Worker through /admin/api/.
    const path = pathname.startsWith('/admin/api/') ? pathname.slice(10) : pathname;
    const method = req.method;
    const now = Date.now();
    const from = req.headers.get('origin');
    const sql = (q,...args) => env.DB.prepare(q).bind(...args);
    const headers = new Headers({'cache-control':'no-store','x-content-type-options':'nosniff'});
    const json = (value,status=200) => Response.json(value,{status,headers});
    const fail = (error,status=400) => json({error},status);
    const open = path === '/site' || path === '/inquiry' || mediaPath.test(path);
    if (open) {
      headers.set('Access-Control-Allow-Origin',publicOrigins.includes(from) ? from : publicOrigins[0]);
      headers.set('Vary','Origin');
      headers.set('Access-Control-Allow-Methods','GET, POST, OPTIONS');
      headers.set('Access-Control-Allow-Headers','Content-Type');
      if (method === 'OPTIONS') return new Response(null,{headers});
    }
    if (method === 'GET' && hostname.endsWith('.workers.dev') && /^\/(admin(\/.*)?)?$/.test(pathname))
      return Response.redirect('https://estefano.design/admin/',302);
    if (method === 'GET' && (path === '/' || path === '/admin')) return Response.redirect(origin + '/admin/',302);
    if (method === 'GET' && path.startsWith('/admin/')) {
      const asset = await env.UI.fetch(req);
      const response = new Response(asset.body,asset);
      response.headers.set('Content-Security-Policy', "default-src 'self'; connect-src 'self' blob:; frame-ancestors 'none'; object-src 'none'; form-action 'none'; base-uri 'none'; img-src 'self' blob: https://estefano.design https://sigmaone-eth.github.io; media-src 'self' blob: https://estefano.design");
      response.headers.set('Cache-Control','no-store');
      return response;
    }
    async function catalog(privateView) {
      const {revision,content} = await sql('SELECT revision, content FROM site WHERE id=1').first();
      const data = JSON.parse(content);
      // Original rows stored plain URLs. Upgrade them only when the editor next saves.
      const items = data.trail.map(item => typeof item === 'string' ? {url:item,hidden:false} : item);
      const trail = privateView ? items : items.filter(item => !item.hidden).map(item => item.url);
      const pieces = privateView ? data.pieces : data.pieces.filter(piece=>!piece.hidden);
      return json({revision,pieces,trail});
    }
    if (method === 'GET' && path === '/site') return catalog(false);
    if (method === 'GET' && mediaPath.test(path)) {
      const bytes = await env.MEDIA.get(path,'arrayBuffer');
      if (!bytes) return fail('Missing media',404);
      headers.set('Content-Type',path.endsWith('.mp4')?'video/mp4':'image/jpeg');
      headers.set('Cache-Control','public, max-age=31536000, immutable');
      headers.set('Accept-Ranges','bytes');
      const range = /^bytes=(\d+)-(\d*)$/.exec(req.headers.get('range') || '');
      if (!range) return new Response(bytes,{headers});
      const start = +range[1], end = Math.min(bytes.byteLength-1,range[2]?+range[2]:Infinity);
      if (start > end) return fail('Range unavailable',416);
      headers.set('Content-Range','bytes '+start+'-'+end+'/'+bytes.byteLength);
      return new Response(bytes.slice(start,end+1),{status:206,headers});
    }
    if (method !== 'GET' && !(path === '/inquiry' ? publicOrigins : [origin]).includes(from)) return fail('Forbidden',403);
    async function limited(max) {
      const key = await digest(path + req.headers.get('cf-connecting-ip') + env.ADMIN_PASSWORD);
      await sql('DELETE FROM limits WHERE expires < ?',now).run();
      const row = await sql('INSERT INTO limits VALUES (?,1,?) ON CONFLICT(key) DO UPDATE SET attempts=attempts+1 RETURNING attempts',key,now+900000).first();
      return row.attempts > max;
    }
    let body;
    if (method === 'POST') {
      if (!req.headers.get('content-type')?.startsWith('application/json') || Number(req.headers.get('content-length')) > (path === '/site'?180000:16000)) return fail('Invalid request');
      try { body = await req.json(); } catch { return fail('Invalid request'); }
      if (!body || typeof body !== 'object') return fail('Invalid request');
    }
    if (path === '/inquiry' && method === 'POST') {
      if (await limited(5)) return fail('Please try again in 15 minutes.',429);
      if (body.website) return json({ok:true});
      const [name,email,date,message] = ['name','email','date','message'].map(k=>String(body[k]||'').trim());
      if (!name || name.length>100 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length>254 ||
          (date && !/^\d{4}-\d{2}-\d{2}$/.test(date)) || !message || message.length>2500)
        return fail('Check your name, email and project details.');
      await sql('INSERT INTO inbox (id,created,name,email,date,message) VALUES (?,?,?,?,?,?)',crypto.randomUUID(),now,name,email,date,message).run();
      return json({ok:true});
    }
    if (!env.ADMIN_PASSWORD) return fail('Unavailable',503);
    if (path === '/login' && method === 'POST') {
      if (await limited(10)) return fail('Please try again in 15 minutes.',429);
      if (!crypto.subtle.timingSafeEqual(encoder.encode(await digest(String(body.password))),encoder.encode(await digest(env.ADMIN_PASSWORD))))
        return fail('Incorrect password.',401);
      const key = crypto.randomUUID()+crypto.randomUUID();
      await sql('DELETE FROM sessions WHERE expires<=?',now).run();
      await sql('INSERT INTO sessions VALUES (?,?)',await digest(key+env.ADMIN_PASSWORD),now+28800000).run();
      headers.set('Set-Cookie','__Host-portfolio='+key+'; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=28800');
      return json({ok:true});
    }
    const key = /(?:^|; )__Host-portfolio=([^;]+)/.exec(req.headers.get('cookie')||'')?.[1];
    const hash = key && await digest(key+env.ADMIN_PASSWORD);
    if (!hash || !await sql('SELECT 1 FROM sessions WHERE hash=? AND expires>?',hash,now).first()) return fail('Sign in again.',401);
    if (path === '/studio' && method === 'GET') return catalog(true);
    if (path === '/logout' && method === 'POST') {
      await sql('DELETE FROM sessions WHERE hash=?',hash).run();
      headers.set('Set-Cookie','__Host-portfolio=; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=0');
      return json({ok:true});
    }
    if (path === '/analytics' && method === 'GET') {
      if (!env.CF_ANALYTICS_TOKEN) return json({configured:false});
      const days = [7,30,90].find(n=>n === Number(searchParams.get('days'))) || 7;
      const stats = await readAnalytics(env,days,now).catch(()=>null);
      if (!stats) return fail('Cloudflare analytics did not respond. Try again in a minute.',502);
      const {start,...rest} = stats;
      const {total} = await sql('SELECT COUNT(*) AS total FROM inbox WHERE created>=?',start).first();
      return json({configured:true,...rest,inquiries:total});
    }
    if (path === '/inbox' && method === 'GET') return json((await sql('SELECT * FROM inbox ORDER BY created DESC').all()).results);
    if (path === '/inbox' && method === 'POST' && ['Read','Archived','New'].includes(body.state)) {
      await sql('UPDATE inbox SET state=? WHERE id=?',body.state,body.id).run();
      return json({ok:true});
    }
    if (path === '/site' && method === 'POST') {
      if (Array.isArray(body.trail) && body.trail.some(item=>typeof item === 'string')) return fail('Reload the editor before publishing.',409);
      if (!validSite(body)) return fail('Check the project fields and link.');
      const updated = await sql('UPDATE site SET content=?, revision=revision+1 WHERE id=1 AND revision=? RETURNING revision',JSON.stringify({pieces:body.pieces,trail:body.trail}),body.revision).first();
      return updated ? json(updated) : fail('The collection has changed. Reload before saving.',409);
    }
    if (path === '/upload' && method === 'PUT') {
      const video = req.headers.get('content-type') === 'video/mp4';
      const max = (video ? 20 : 2)*1024*1024;
      if (!(Number(req.headers.get('content-length')) > 0 && Number(req.headers.get('content-length')) <= max)) return fail('File too large.',413);
      const bytes = new Uint8Array(await req.arrayBuffer());
      if (video ? String.fromCharCode(...bytes.slice(4,8)) !== 'ftyp' : bytes[0]!==255 || bytes[1]!==216) return fail('Invalid media.');
      const url = '/media/'+crypto.randomUUID()+(video?'.mp4':'.jpg');
      await env.MEDIA.put(url,bytes);
      return json({url});
    }
    return fail('Not found',404);
  }
};
