(() => {
  const origin = 'https://estefano-portfolio-api.estefanogomez23.workers.dev';
  const local = ['localhost','127.0.0.1'].includes(location.hostname);
  // Cloudflare branch previews (staging.<project>.pages.dev) show the branch's own pieces.js.
  const preview = local || /^[\w-]+\.[\w-]+\.pages\.dev$/.test(location.hostname);
  const defaultTrail = ['01','09','02','03','04','05','06','07','08'].map(n=>'assets/work/'+n+'.jpg');
  const fallback = { pieces: [], trail: [] };
  const url = path => path?.startsWith('/media/') ? origin + path : path;
  window.siteContent = preview && !location.search.includes('live') ? Promise.resolve({pieces:window.portfolioPieces.filter(p=>!p.hidden),trail:defaultTrail}) :
    fetch(origin+'/site', {signal:AbortSignal.timeout?.(4500)})
      .then(r=>r.json()).then(data=>({
        pieces:data.pieces.map(p=>({...p,img:url(p.img),video:url(p.video),videoHd:url(p.videoHd)})),
        trail:data.trail.map(url)
      })).catch(()=>fallback);

  const form = document.querySelector('#inquiry');
  const status = form.querySelector('[role=status]');
  const send = form.querySelector('button');
  form.addEventListener('submit',async event=>{
    event.preventDefault();
    if (preview) {
      status.textContent = 'Preview copy. Send inquiries on the live website.';
      return;
    }
    send.disabled = true;
    status.textContent = 'Sending…';
    try {
      const response = await fetch(origin+'/inquiry',{
        method:'POST',headers:{'Content-Type':'application/json'},
        body:JSON.stringify(Object.fromEntries(new FormData(form))),
        signal:AbortSignal.timeout?.(15000)
      });
      const result = await response.json();
      if (!response.ok || !result.ok) {
        status.textContent = result.error || 'Please try again or email me below.';
        return;
      }
      form.reset();
      status.textContent = 'Thanks for reaching out. I’ll reply by email.';
    } catch {
      status.textContent = 'Couldn’t confirm delivery. Please email me below.';
    } finally { send.disabled = false; }
  });
})();
