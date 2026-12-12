// Keep one decoder and playback position per piece across both views.
function createLoop(container, piece) {
  const clip = document.createElement('video');
  clip.loop = clip.muted = clip.defaultMuted = clip.playsInline = true;
  clip.poster = piece.img;
  clip.setAttribute('aria-hidden', 'true');
  container.append(clip);
  let wanted = false;
  let blocked = false;
  function retry() {
    if (wanted && !document.hidden) {
      clip.play().then(disarm, () => {
        if (!wanted || blocked || clip.error) return;
        blocked = true;
        window.addEventListener('touchend', retry, { passive: true });
        window.addEventListener('click', retry);
      });
    }
  }
  function disarm() {
    blocked = false;
    window.removeEventListener('touchend', retry);
    window.removeEventListener('click', retry);
  }
  clip.onended = () => { clip.currentTime = 0; retry(); };
  clip.onerror = () => { disarm(); clip.hidden = true; };
  clip.onplaying = () => { if (!wanted || document.hidden) clip.pause(); };
  return {
    show(visible) {
      wanted = visible && !document.hidden;
      if (!wanted) {
        disarm();
        clip.pause();
      } else if (clip.paused && !clip.error) {
        if (!clip.src) clip.src = piece.video;
        retry();
      }
    },
    move(parent) {
      if (parent.moveBefore && clip.isConnected) parent.moveBefore(clip, null);
      else parent.append(clip);
      retry();
    }
  };
}
