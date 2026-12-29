// Two files per clip: a light one and Full HD. Tiles too big for the light file, and the
// full-screen view, play Full HD. The light file stands in whenever Full HD is not ready,
// then hands over at the same moment of the loop. Phones and data saver stay light in the gallery.
let slowConnection = false;
// On ordinary connections Full HD upgrades run one at a time, so they never starve a light file.
let upgrading = null;
const upgradeQueue = new Set();
function endUpgrade(owner) {
  upgradeQueue.delete(owner);
  if (upgrading !== owner) return;
  upgrading = null;
  const next = upgradeQueue.values().next().value;
  if (next) { upgradeQueue.delete(next); next(); }
}

function createLoop(container, piece) {
  let wanted = false;
  let blocked = false;
  let sound = false;
  let full = false; // in the full-screen view
  let tileHd = null; // does the gallery tile itself need Full HD?
  let hd = null;
  let hdReady = false;
  let hdFailed = false;
  let stalls = 0;
  let timer = 0;
  let lightFirst = false; // Full HD was too slow to arrive, so it waits for the light file
  let lightReady = false;
  let swapping = false;
  const light = make();
  let shown = light;
  container.append(light);

  function make() {
    const el = document.createElement('video');
    el.loop = el.muted = el.defaultMuted = el.playsInline = true;
    el.preload = 'auto';
    el.disableRemotePlayback = true;
    el.setAttribute('aria-hidden', 'true');
    el.onended = () => { if (wanted && el === shown) { el.currentTime = 0; play(el); } };
    el.onplaying = () => { if (!wanted || document.hidden) el.pause(); };
    return el;
  }
  function wantsHd() {
    if (!piece.videoHd || hdFailed) return false;
    if (full) return true;
    if (tileHd === null) {
      const box = container.getBoundingClientRect();
      const pixels = Math.max(box.width, box.height * 16 / 9) * (window.devicePixelRatio || 1);
      tileHd = pixels > 800 && window.innerWidth >= 768 && !navigator.connection?.saveData;
    }
    return tileHd && !slowConnection;
  }
  function loadLight() {
    if (light.getAttribute('src') || light.error) return;
    light.poster = piece.img;
    light.src = piece.video;
  }
  function loadHd() {
    if (hd) return;
    const el = hd = make();
    hdReady = false;
    el.style.opacity = '0';
    el.oncanplaythrough = () => {
      if (hd !== el || hdReady) return;
      hdReady = true;
      endUpgrade(start);
      if (wanted && !document.hidden) start();
    };
    el.onerror = () => {
      if (hd !== el) return;
      hdFailed = true;
      dropHd();
      if (wanted) start();
    };
    // Running dry twice means the connection cannot keep up: the gallery goes light.
    el.onwaiting = () => {
      if (shown !== el || full || el.seeking || !el.buffered.length) return;
      if (el.buffered.end(el.buffered.length - 1) >= el.duration - .1) return;
      if (++stalls < 2) return;
      slowConnection = true;
      toLight();
    };
    el.src = piece.videoHd;
    light.parentNode.append(el);
  }
  function dropHd() {
    if (!hd) return;
    const el = hd;
    hd = null;
    hdReady = swapping = false;
    shown = light;
    endUpgrade(start);
    el.onerror = el.oncanplaythrough = el.onwaiting = el.onplaying = el.onended = null;
    el.pause();
    el.removeAttribute('src');
    el.load();
    el.remove();
  }
  // Runs once the element has really painted a frame, so a swap never flashes.
  function onFrame(el, done) {
    if (el.requestVideoFrameCallback) el.requestVideoFrameCallback(done);
    else el.addEventListener('timeupdate', done, { once: true });
  }
  function toHd() {
    const el = hd;
    // Already mid-swap: the tile left the screen and came back, so just resume.
    if (swapping) { play(el); return; }
    swapping = true;
    const reveal = () => {
      if (hd !== el || !swapping) return;
      swapping = false;
      el.style.opacity = '';
      shown = el;
      applySound();
      light.pause();
      // This tile never goes back to the light file, so free its decoder.
      if (tileHd && light.getAttribute('src')) { light.removeAttribute('src'); light.load(); }
      if (!wanted) el.pause();
    };
    if (light.currentTime && el.duration) el.currentTime = light.currentTime % el.duration;
    play(el);
    onFrame(el, reveal);
  }
  function toLight() {
    if (!hd) return;
    if (!wanted || shown !== hd) { dropHd(); loadLight(); if (wanted) play(light); return; }
    const el = hd;
    loadLight();
    const at = el.currentTime;
    const go = () => {
      if (hd !== el) return;
      light.currentTime = at % (light.duration || at + 1);
      play(light);
      onFrame(light, () => { if (hd === el && !wantsHd()) dropHd(); });
    };
    if (light.readyState >= 1) go();
    else light.addEventListener('loadedmetadata', go, { once: true });
  }
  function clearTimer() {
    clearTimeout(timer);
    timer = 0;
  }
  function disarm() {
    blocked = false;
    window.removeEventListener('touchend', start);
    window.removeEventListener('click', start);
  }
  // Only the visible player is ever audible.
  function applySound() {
    light.muted = !(sound && shown === light);
    if (hd) hd.muted = !(sound && shown === hd);
  }
  function play(el) {
    const playing = el.play();
    if (!playing || !playing.then) return;
    playing.then(disarm, (err) => {
      if (!wanted || document.hidden || el.error || blocked) return;
      if (!err || err.name !== 'NotAllowedError') return;
      // Autoplay refused (low power mode): start on the next tap instead.
      blocked = true;
      window.addEventListener('touchend', start, { passive: true });
      window.addEventListener('click', start);
    });
  }
  // Full HD is not here in time: stop that download and give the light file the whole connection.
  function fallBack() {
    timer = 0;
    if (!hd || hdReady || full || shown === hd) return;
    lightFirst = true;
    dropHd();
    loadLight();
    if (wanted) playLight();
  }
  function playLight() {
    if (!wanted || document.hidden || light.error || shown === hd) return;
    loadLight();
    play(light);
  }
  function start() {
    clearTimer();
    if (!wanted || document.hidden) return;
    if (wantsHd()) {
      if (!hd && lightFirst && !full) {
        playLight();
        if (!lightReady) return; // comes back here once it is
        if (upgrading && upgrading !== start) { upgradeQueue.add(start); return; }
        upgrading = start;
      }
      loadHd();
      if (shown === hd) { if (hd.paused) play(hd); return; }
      if (hdReady) { toHd(); return; }
      // Give Full HD a moment, then let the light file stand in.
      if (full || light.getAttribute('src')) playLight();
      else timer = setTimeout(fallBack, 350);
      return;
    }
    if (shown === hd && hd) toLight();
    else playLight();
  }
  light.oncanplaythrough = () => {
    if (lightReady) return;
    lightReady = true;
    if (lightFirst && wanted) start();
  };
  light.onerror = () => {
    if (!light.getAttribute('src')) return;
    if (lightFirst) { lightReady = true; if (wanted) start(); }
    disarm();
    light.style.opacity = '0'; // the cover image is behind it
  };

  return {
    // Called about a screen before the tile appears, so the decoder is warm on arrival.
    prepare() {
      if (!wantsHd()) { loadLight(); return; }
      if (hd || light.getAttribute('src')) return; // already on screen and loading
      loadHd();
      setTimeout(fallBack, 500);
    },
    sound(on) {
      sound = on;
      applySound();
      if (on) start();
    },
    show(visible, delay) {
      wanted = visible && !document.hidden;
      clearTimer();
      if (!wanted) {
        disarm();
        light.pause();
        upgradeQueue.delete(start);
        if (hd && !hdReady && lightFirst) dropHd(); // stop an unfinished upgrade nobody can see
        else if (hd) hd.pause();
        return;
      }
      if (delay > 0) timer = setTimeout(start, delay);
      else start();
    },
    move(parent, useHd) {
      full = useHd;
      const els = hd ? [light, hd] : [light];
      els.forEach((el) => {
        if (parent.moveBefore && el.isConnected) parent.moveBefore(el, null);
        else parent.append(el);
      });
      if (!wantsHd() && hd) toLight();
      else start();
    }
  };
}
