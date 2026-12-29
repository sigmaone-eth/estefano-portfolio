// One decoder per card. Tiles too big for the light file play Full HD in the gallery too;
// the rest upgrade only while fullscreen. Phones and data saver always start light.
function createLoop(container, piece) {
  const clip = document.createElement('video');
  clip.loop = clip.muted = clip.defaultMuted = clip.playsInline = true;
  clip.preload = 'metadata';
  clip.disableRemotePlayback = true;
  clip.poster = piece.img;
  clip.setAttribute('aria-hidden', 'true');
  container.append(clip);
  let wanted = false;
  let blocked = false;
  let timer = 0;
  let hd = null;
  let sound = false;

  let gallerySrc = '';
  function pickSrc() {
    if (gallerySrc) return gallerySrc;
    const box = container.getBoundingClientRect();
    const pixels = Math.max(box.width, box.height * 16 / 9) * (window.devicePixelRatio || 1);
    const light = window.innerWidth < 768 || navigator.connection?.saveData;
    gallerySrc = piece.videoHd && !light && pixels > 800 ? piece.videoHd : piece.video;
    return gallerySrc;
  }
  function clearTimer() {
    if (!timer) return;
    clearTimeout(timer);
    timer = 0;
  }
  function dropHd() {
    if (!hd) return;
    hd.oncanplay = hd.onerror = hd.onplaying = null;
    hd.pause();
    hd.removeAttribute('src');
    hd.load();
    hd.remove();
    hd = null;
    clip.hidden = false;
  }
  function disarm() {
    blocked = false;
    window.removeEventListener('touchend', retry);
    window.removeEventListener('click', retry);
  }
  function activeEl() {
    return hd && !hd.hidden ? hd : clip;
  }
  // Only the visible player is ever audible.
  function applySound() {
    const target = activeEl();
    clip.muted = !(sound && target === clip);
    if (hd) hd.muted = !(sound && target === hd);
  }
  function retry() {
    clearTimer();
    const target = activeEl();
    if (!wanted || document.hidden || target.error) return;
    if (!target.src) target.src = target === hd ? piece.videoHd : pickSrc();
    const playing = target.play();
    if (!playing || !playing.then) return;
    playing.then(disarm, (err) => {
      if (!wanted || document.hidden || target.error) return;
      if (err && err.name === 'AbortError') return;
      if (blocked) return;
      blocked = true;
      window.addEventListener('touchend', retry, { passive: true });
      window.addEventListener('click', retry);
    });
  }
  clip.onended = () => {
    if (!wanted || document.hidden || hd) return;
    clip.currentTime = 0;
    retry();
  };
  clip.onerror = () => {
    clearTimer();
    // If Full HD fails, fall back to the light file before giving up.
    if (gallerySrc && gallerySrc !== piece.video) {
      gallerySrc = piece.video;
      clip.src = gallerySrc;
      if (wanted) retry();
      return;
    }
    disarm();
    clip.hidden = true;
  };
  clip.onplaying = () => { if (!wanted || document.hidden || (hd && !hd.hidden)) clip.pause(); };

  function mountHd(parent) {
    if (!piece.videoHd || hd || clip.src && gallerySrc === piece.videoHd) return;
    const el = document.createElement('video');
    el.loop = el.muted = el.defaultMuted = el.playsInline = true;
    el.preload = 'auto';
    el.disableRemotePlayback = true;
    el.setAttribute('aria-hidden', 'true');
    el.hidden = true;
    el.src = piece.videoHd;
    el.oncanplay = () => {
      el.oncanplay = null;
      if (hd !== el || !wanted || document.hidden) return;
      if (clip.readyState >= 1 && isFinite(clip.currentTime) && el.duration) {
        el.currentTime = clip.currentTime % el.duration;
      }
      el.hidden = false;
      applySound();
      el.play().then(() => {
        if (hd === el) clip.pause();
      }, () => {});
    };
    el.onerror = () => { if (hd === el) dropHd(); };
    el.onplaying = () => { if (!wanted || document.hidden) el.pause(); };
    hd = el;
    parent.append(el);
  }

  return {
    sound(on) {
      sound = on;
      applySound();
      if (on) retry();
    },
    show(visible, delay) {
      wanted = visible && !document.hidden;
      clearTimer();
      const target = activeEl();
      if (!wanted) {
        disarm();
        if (!clip.paused) clip.pause();
        if (hd && !hd.paused) hd.pause();
        return;
      }
      if (target.error) return;
      if (!target.paused && target.readyState >= 2) return;
      if (delay > 0) timer = setTimeout(retry, delay);
      else retry();
    },
    move(parent, useHd) {
      if (!useHd) dropHd();
      if (parent.moveBefore && clip.isConnected) parent.moveBefore(clip, null);
      else parent.append(clip);
      retry();
      if (useHd && piece.videoHd) mountHd(parent);
    }
  };
}
