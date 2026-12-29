// Keep one lightweight decoder per card and upgrade to Full HD only while fullscreen.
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
    if (!target.src) target.src = target === hd ? piece.videoHd : piece.video;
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
  clip.onerror = () => { clearTimer(); disarm(); clip.hidden = true; };
  clip.onplaying = () => { if (!wanted || document.hidden || (hd && !hd.hidden)) clip.pause(); };

  function mountHd(parent) {
    if (!piece.videoHd || hd) return;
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
