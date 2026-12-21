// Keep one decoder and playback position per piece across both views.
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

  function clearTimer() {
    if (!timer) return;
    clearTimeout(timer);
    timer = 0;
  }
  function disarm() {
    blocked = false;
    window.removeEventListener('touchend', retry);
    window.removeEventListener('click', retry);
  }
  function retry() {
    clearTimer();
    if (!wanted || document.hidden || clip.error) return;
    if (!clip.src) clip.src = piece.video;
    const playing = clip.play();
    if (!playing || !playing.then) return;
    playing.then(disarm, (err) => {
      if (!wanted || document.hidden || clip.error) return;
      if (err && err.name === 'AbortError') return;
      if (blocked) return;
      blocked = true;
      window.addEventListener('touchend', retry, { passive: true });
      window.addEventListener('click', retry);
    });
  }
  clip.onended = () => {
    if (!wanted || document.hidden) return;
    clip.currentTime = 0;
    retry();
  };
  clip.onerror = () => { clearTimer(); disarm(); clip.hidden = true; };
  clip.onplaying = () => { if (!wanted || document.hidden) clip.pause(); };

  return {
    show(visible, delay) {
      wanted = visible && !document.hidden;
      clearTimer();
      if (!wanted) {
        disarm();
        if (!clip.paused) clip.pause();
        return;
      }
      if (clip.error) return;
      if (!clip.paused && clip.readyState >= 2) return;
      if (delay > 0) timer = setTimeout(retry, delay);
      else retry();
    },
    move(parent) {
      if (parent.moveBefore && clip.isConnected) parent.moveBefore(clip, null);
      else parent.append(clip);
      retry();
    }
  };
}
