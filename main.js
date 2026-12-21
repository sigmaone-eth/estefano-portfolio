(function () {
  'use strict';

  var gsap = window.gsap;
  var Lenis = window.Lenis;
  var canHover = window.matchMedia('(hover: hover) and (pointer: fine)').matches;
  var reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var css = getComputedStyle(document.documentElement);
  var color = {
    bg: css.getPropertyValue('--bg').trim(),
    surface: css.getPropertyValue('--surface').trim(),
    text: css.getPropertyValue('--text').trim(),
    line: css.getPropertyValue('--line').trim(),
    accentText: css.getPropertyValue('--accent-text').trim(),
    accentRgb: '255, 106, 51'
  };

  var TRAIL = [];
  var TRAIL_CACHE = [];
  function preloadTrail(urls) {
    TRAIL = (urls || []).map(function (src) {
      return /^assets\/work\/\d+\.jpg$/.test(src) ? src.replace('assets/work/', 'assets/work/trail/') : src;
    });
    TRAIL_CACHE = [];
    TRAIL.forEach(function (src) {
      var img = new Image();
      img.decoding = 'async';
      img.onload = function () {
        if (img.naturalWidth) TRAIL_CACHE.push(src);
      };
      img.src = src;
      if (img.decode) img.decode().catch(function () {});
    });
  }
  window.siteContent.then(function (data) {
    preloadTrail(data.trail);
    gallery(data.pieces);
  });

  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
  function rnd(x) { var v = Math.sin(x) * 43758.5453; return v - Math.floor(v); }
  // Element-local pointer position (handles any CSS scaling of the element).
  function local(el, e) {
    var r = el.getBoundingClientRect(), k = r.width / (el.offsetWidth || r.width || 1);
    return { x: (e.clientX - r.left) / k, y: (e.clientY - r.top) / k, k: k, r: r };
  }

  /* ---------------------------------------------------------------- Lenis + GSAP */
  var lenis = null;
  if (!reduce && Lenis) {
    lenis = new Lenis({ lerp: 0.1, smoothWheel: true, autoRaf: !gsap });
    if (gsap) {
      gsap.ticker.add(function (time) { lenis.raf(time * 1000); });
      gsap.ticker.lagSmoothing(0);
    }
    // In-page links: Lenis's own `anchors` option smooth-scrolls but doesn't cancel the browser's
    // instant hash jump, so the two fight and the first click glitches. Cancel the jump, then scroll.
    document.addEventListener('click', function (e) {
      if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      var a = e.target.closest && e.target.closest('a[href^="#"]');
      if (!a) return;
      var hash = a.getAttribute('href');
      var dest = hash === '#top' || hash === '#' ? 0 : document.getElementById(decodeURIComponent(hash.slice(1)));
      if (dest == null) return;
      e.preventDefault();
      // Resync first: after scrollbar, keyboard or touch scrolling Lenis can still hold an old
      // position, and it measures the target from that, overshooting the section.
      lenis.reset();
      lenis.scrollTo(dest);
      if (history.replaceState) history.replaceState(null, '', hash);
    });
  }

  /* ---------------------------------------------------------------- Magnet buttons */
  if (canHover && !reduce && gsap) {
    document.querySelectorAll('.magnet').forEach(function (el) {
      el.addEventListener('mousemove', function (e) {
        var r = el.getBoundingClientRect();
        gsap.to(el, { x: (e.clientX - (r.left + r.width / 2)) * 0.25, y: (e.clientY - (r.top + r.height / 2)) * 0.35, duration: 0.4, ease: 'power3.out', overwrite: true });
      });
      el.addEventListener('mouseleave', function () {
        gsap.to(el, { x: 0, y: 0, duration: 0.5, ease: 'power3.out', overwrite: true });
      });
    });
  }

  /* ---------------------------------------------------------------- Cursor grid */
  (function cursorGrid() {
    var cv = document.querySelector('.grid-canvas');
    if (!cv) return;
    var ctx = cv.getContext('2d'), size = 56, w = 0, h = 0, radius = size * 3.5;
    var portrait = document.querySelector('.face-panel'), gridTop = 0;
    var x = 0, y = 0, lastMove = 0, frame = 0;
    var workButtonRow = document.querySelector('.hero-copy .cta-row');
    function alignGrid() {
      var portraitTop = portrait.getBoundingClientRect().top;
      gridTop = (portraitTop + window.scrollY) % size;
      // Align the resting button without moving the bio or its magnetic hover target.
      workButtonRow.style.transform = '';
      if (window.matchMedia('(min-width: 1024px)').matches) {
        var bottom = workButtonRow.getBoundingClientRect().bottom - portraitTop;
        var shift = Math.ceil(bottom / size) * size - bottom;
        workButtonRow.style.transform = 'translateY(' + shift + 'px)';
      }
      if (frame) cancelAnimationFrame(frame);
      frame = 0;
      ctx.clearRect(0, 0, w, h);
    }
    function draw() {
      frame = 0;
      ctx.clearRect(0, 0, w, h);
      var age = performance.now() - lastMove;
      if (age >= 800) return;

      // Keep the lines anchored to the page as the cursor reveals them.
      var top = gridTop - window.scrollY;
      var leftLine = Math.ceil((x - radius) / size) * size;
      var topLine = Math.ceil((y - radius - top) / size) * size + top;
      var ink = ctx.createRadialGradient(x, y, 0, x, y, radius);
      ink.addColorStop(0, 'rgba(' + color.accentRgb + ', .42)');
      ink.addColorStop(.45, 'rgba(' + color.accentRgb + ', .16)');
      ink.addColorStop(1, 'rgba(' + color.accentRgb + ', 0)');
      ctx.globalAlpha = Math.pow(clamp((800 - age) / 700, 0, 1), 2);
      ctx.strokeStyle = ink;
      ctx.beginPath();
      for (var col = leftLine; col <= x + radius; col += size) {
        ctx.moveTo(col + .5, y - radius);
        ctx.lineTo(col + .5, y + radius);
      }
      for (var row = topLine; row <= y + radius; row += size) {
        ctx.moveTo(x - radius, Math.round(row) + .5);
        ctx.lineTo(x + radius, Math.round(row) + .5);
      }
      ctx.stroke();
      frame = requestAnimationFrame(draw);
    }
    function resize() {
      w = window.innerWidth;
      h = window.innerHeight;
      cv.width = w;
      cv.height = h;
      var width = document.documentElement.clientWidth;
      document.querySelector('.work-head').style.setProperty('--grid-inset', (width % size || size) + 'px');
      alignGrid();
    }
    resize();
    new ResizeObserver(alignGrid).observe(document.querySelector('.hero-copy'));
    window.addEventListener('resize', resize);
    if (canHover && !reduce) {
      window.addEventListener('pointermove', function (e) {
        if (e.pointerType === 'touch') return;
        x = e.clientX;
        y = e.clientY;
        lastMove = performance.now();
        if (!frame) frame = requestAnimationFrame(draw);
      }, { passive: true });
    }
  })();

  /* ---------------------------------------------------------------- Click spark (portfolio) */
  (function clickSpark() {
    var cv = document.querySelector('.spark-canvas'), zone = document.getElementById('work');
    if (!cv || !zone || reduce) return;
    var ctx = cv.getContext('2d'), sparks = [], w = 0, h = 0, running = false;
    function size() {
      var dpr = Math.min(window.devicePixelRatio || 1, 2);
      w = window.innerWidth; h = window.innerHeight;
      cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }
    function frame(now) {
      ctx.clearRect(0, 0, w, h);
      ctx.strokeStyle = color.accentText; ctx.lineWidth = 2; ctx.lineCap = 'round';
      sparks = sparks.filter(function (s) {
        var t = (now - s.start) / 400;
        if (t >= 1) return false;
        var e = 1 - Math.pow(1 - t, 3), d = 6 + e * 26, len = 12 * (1 - e);
        ctx.beginPath();
        ctx.moveTo(s.x + Math.cos(s.a) * d, s.y + Math.sin(s.a) * d);
        ctx.lineTo(s.x + Math.cos(s.a) * (d + len), s.y + Math.sin(s.a) * (d + len));
        ctx.stroke();
        return true;
      });
      running = sparks.length > 0;
      if (running) requestAnimationFrame(frame);
    }
    size();
    window.addEventListener('resize', size);
    zone.addEventListener('pointerdown', function (e) {
      var now = performance.now();
      for (var i = 0; i < 8; i++) sparks.push({ x: e.clientX, y: e.clientY, a: i / 8 * Math.PI * 2, start: now });
      if (!running) { running = true; requestAnimationFrame(frame); }
    });
  })();

  /* ---------------------------------------------------------------- Hero: face square + image trail */
  (function hero() {
    var panel = document.querySelector('.face-panel');
    if (!panel) return;
    var trail = panel.querySelector('.trail'), last = null, pick = 0, toggle = panel.querySelector('.face-toggle');
    function dropStill(x, y) {
      var pool = TRAIL_CACHE.length ? TRAIL_CACHE : TRAIL;
      if (reduce || !pool.length) return;
      var src = pool[pick++ % pool.length];
      var img = new Image();
      img.alt = '';
      img.style.left = x + 'px';
      img.style.top = y + 'px';
      img.addEventListener('animationend', function () { img.remove(); });
      function show() {
        if (!img.naturalWidth) return;
        trail.appendChild(img);
        while (trail.children.length > 14) trail.firstChild.remove();
      }
      img.src = src;
      if (img.complete && img.naturalWidth) show();
      else img.addEventListener('load', show, { once: true });
    }
    if (canHover) {
      var faceLink = panel.querySelector('.face-link');
      panel.addEventListener('mousemove', function (e) {
        var p = local(panel, e), box = faceLink.getBoundingClientRect(), margin = box.width * 0.22;
        var near = e.clientX > box.left - margin && e.clientX < box.right + margin &&
          e.clientY > box.top - margin && e.clientY < box.bottom + margin;
        panel.classList.toggle('face-on', near);
        if (near) return;
        if (last && Math.abs(p.x - last.x) + Math.abs(p.y - last.y) < 70) return;
        last = { x: p.x, y: p.y };
        dropStill(p.x, p.y);
      });
      panel.addEventListener('mouseleave', function () { panel.classList.remove('face-on'); });
    }
    if (toggle) {
      toggle.addEventListener('click', function () {
        var on = !panel.classList.contains('face-on');
        panel.classList.toggle('face-on', on);
        toggle.textContent = on ? 'HIDE ×' : 'TAP TO REVEAL';
        if (on) for (var n = 0; n < 5; n++) dropStill(panel.offsetWidth * (.25 + Math.random() * .5), panel.offsetHeight * (.7 + Math.random() * .2));
      });
    }
  })();

  /* ---------------------------------------------------------------- Dither veil: live code portrait */
  // The portrait is ordered-dithered into 0 / 1 / $ characters by brightness. The characters keep
  // re-rolling and a "typing" band sweeps down the frame rewriting each line, so it reads like code
  // being written. The cursor burns through to the photo, which knits back cell by cell.
  (function ditherVeil() {
    var cv = document.querySelector('.dither');
    if (!cv) return;
    var ctx = cv.getContext('2d'), photo = document.querySelector('.face-photo');
    var img = document.createElement('canvas');
    img.width = img.height = 0;
    function preparePortrait() {
      if (!photo.naturalWidth) return;
      img.width = photo.naturalWidth;
      img.height = photo.naturalHeight;
      var layer = img.getContext('2d');
      layer.clip(new Path2D(document.querySelector('#portrait-cutout path').getAttribute('d')));
      layer.drawImage(photo, 0, 0);
      var pixel = document.querySelector('.face-pixel');
      pixel.getContext('2d').drawImage(img, 0, 0, pixel.width, pixel.height);
      build();
    }
    var cell = 8, cols = 0, rows = 0, lum, alpha, glyph, heat, rate, live = {}, fitBox;
    var bayer = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
    var fresh, freshLive = {}, spanL, spanR, writers = [], lastTick = 0, lastT = 0, visible = true, running = false;

    // Fit the source to the code grid, including rounding on fractional cell boundaries.
    function fit(iw, ih, W, H) {
      var k = Math.max(W / iw, H / ih), fw = iw * k, fh = ih * k;
      return { x: (W - fw) / 2, y: -Math.min(fh - H, fh * 0.27), w: fw, h: fh };
    }
    function roll(l) {
      var r = Math.random();
      if (l > 0.62) return r < 0.6 ? '$' : r < 0.9 ? '1' : '0';
      if (l > 0.38) return r < 0.6 ? '1' : r < 0.85 ? '0' : '$';
      return r < 0.7 ? '0' : '1';
    }
    function paint(i, hot) {
      var c = i % cols, r = (i / cols) | 0, x = c * cell, y = r * cell, hv = heat[i];
      var on = lum[i] > (bayer[(r % 4) * 4 + (c % 4)] + .5) / 16;
      ctx.globalAlpha = 1;
      ctx.fillStyle = color.surface;
      ctx.fillRect(x, y, cell, cell);
      if (hv < 1) {
        ctx.globalAlpha = 1 - hv;
        hot = hot || fresh[i] > 0;
        if (on) {
          ctx.fillStyle = hot ? color.text : color.accentText;
          ctx.fillText(glyph[i], x + cell / 2, y + cell / 2 + .5);
        } else if (alpha[i] > 0.1) {
          ctx.fillStyle = hot ? 'rgba(242,239,233,.45)' : color.line;
          ctx.fillText(glyph[i] === '$' ? '0' : glyph[i], x + cell / 2, y + cell / 2 + .5);
        }
      }
      if (hv > 0) {
        ctx.globalAlpha = Math.min(1, hv * 1.4);
        ctx.drawImage(img, (x - fitBox.x) / fitBox.w * img.width, (y - fitBox.y) / fitBox.h * img.height,
          cell / fitBox.w * img.width, cell / fitBox.h * img.height, x, y, cell, cell);
      }
      ctx.globalAlpha = 1;
    }
    // Typing cursors: each writes a code-like line (random indent and length) inside the figure, then moves down.
    function newLine(w) {
      for (var tries = 0; tries < rows; tries++) {
        w.r = (w.r + 1) % rows;
        if (spanR[w.r] - spanL[w.r] > 3) break;
      }
      var L = spanL[w.r], R = spanR[w.r];
      w.c = Math.min(R - 1, L + Math.floor(Math.random() * 4) * 2);
      w.end = Math.min(R, w.c + 4 + Math.floor(Math.random() * (R - w.c)));
    }
    function caret(w) {
      if (w.r >= rows || w.c >= cols) return;
      ctx.fillStyle = color.text;
      ctx.fillRect(w.c * cell + 1, w.r * cell + 1, cell - 2, cell - 2);
    }
    function type(w, n) {
      w.acc += n;
      while (w.acc >= 1) {
        w.acc--;
        var i = w.r * cols + w.c;
        glyph[i] = roll(lum[i]);
        fresh[i] = 1; freshLive[i] = true;
        paint(i, false);
        w.c++;
        if (w.c >= w.end) newLine(w);
      }
      caret(w);
    }
    function build() {
      var w = cv.offsetWidth, h = cv.offsetHeight;
      if (!w || !h || !img.width) return;
      var dpr = Math.min(window.devicePixelRatio || 1, 2);
      cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.font = "700 9px monospace";
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      cols = Math.ceil(w / cell); rows = Math.ceil(h / cell);
      fitBox = fit(img.width, img.height, w, h);
      var off = document.createElement('canvas');
      off.width = cols; off.height = rows;
      var octx = off.getContext('2d'), g = fit(img.width, img.height, cols, rows);
      octx.drawImage(img, g.x, g.y, g.w, g.h);
      var n = cols * rows, d = octx.getImageData(0, 0, cols, rows).data;
      lum = new Float32Array(n); alpha = new Float32Array(n); glyph = new Array(n);
      heat = new Float32Array(n); rate = new Float32Array(n); live = {};
      fresh = new Float32Array(n); freshLive = {};
      spanL = new Int16Array(rows); spanR = new Int16Array(rows);
      for (var i = 0; i < n; i++) {
        alpha[i] = d[i * 4 + 3] / 255;
        lum[i] = (0.299 * d[i * 4] + 0.587 * d[i * 4 + 1] + 0.114 * d[i * 4 + 2]) / 255 * alpha[i];
        glyph[i] = lum[i] > 0.62 ? '$' : lum[i] > 0.38 ? '1' : '0';
        rate[i] = 0.955 + Math.random() * 0.032;
      }
      for (var y = 0; y < rows; y++) {
        var L = -1, R = -1;
        for (var x = 0; x < cols; x++) if (alpha[y * cols + x] > 0.1) { if (L < 0) L = x; R = x + 1; }
        spanL[y] = Math.max(0, L); spanR[y] = Math.max(0, R);
      }
      writers = [];
      for (var wn = 0; wn < (reduce ? 1 : 3); wn++) {
        var wr = { r: Math.floor(rows * (0.2 + wn * 0.27)), c: 0, end: 0, acc: 0 };
        newLine(wr);
        writers.push(wr);
      }
      for (var j = 0; j < n; j++) paint(j, false);
      start();
    }
    function frame(now) {
      running = false;
      if (!visible || !heat || cv.closest('.page').inert) return;
      if (lastT && now - lastT < 30) { start(); return; }
      var dt = Math.min(64, now - (lastT || now));
      lastT = now;
      // Burn: hot cells cool at their own rates.
      for (var key in live) {
        var i = +key;
        heat[i] *= rate[i];
        if (heat[i] < 0.04) { heat[i] = 0; delete live[key]; }
        paint(i, false);
      }
      // Code runs all the time (slower and calmer with reduced motion): freshly typed characters glow, then settle...
      for (var fk in freshLive) {
        var f = +fk;
        fresh[f] -= dt * 0.0022;
        if (fresh[f] <= 0) { fresh[f] = 0; delete freshLive[fk]; paint(f, false); }
      }
      // ...cursors type new lines...
      for (var wi = 0; wi < writers.length; wi++) type(writers[wi], dt * (reduce ? 0.012 : 0.045));
      // ...and scattered characters keep flipping.
      if (now - lastTick > (reduce ? 400 : 70)) {
        lastTick = now;
        var count = Math.floor(cols * rows * (reduce ? 0.006 : 0.03));
        for (var k = 0; k < count; k++) {
          var idx = (Math.random() * cols * rows) | 0;
          glyph[idx] = roll(lum[idx]);
          paint(idx, false);
        }
        for (var wc = 0; wc < writers.length; wc++) caret(writers[wc]);
      }
      start();
    }
    function start() {
      if (running || !visible || !heat) return;
      running = true;
      requestAnimationFrame(frame);
    }
    function burn(e) {
      if (!heat) return;
      var p = local(cv, e), cx = p.x / cell, cy = p.y / cell, rad = 5;
      for (var r = Math.floor(cy - rad); r <= cy + rad; r++) {
        for (var c = Math.floor(cx - rad); c <= cx + rad; c++) {
          if (r < 0 || c < 0 || r >= rows || c >= cols) continue;
          var d = Math.hypot(c + .5 - cx, r + .5 - cy);
          if (d > rad) continue;
          var i = r * cols + c, v = 1 - d / rad;
          if (v > heat[i]) { heat[i] = v; live[i] = true; }
        }
      }
      start();
    }
    cv.addEventListener('pointermove', burn);
    if (!canHover) document.querySelector('.dither-hint').textContent = 'Drag across to burn through to the photo';
    if (photo.complete) preparePortrait();
    else photo.addEventListener('load', preparePortrait, { once: true });
    new ResizeObserver(build).observe(cv);
    document.addEventListener('portfolio:resume', start);
    new IntersectionObserver(function (entries) { visible = entries[0].isIntersecting; lastT = 0; start(); }).observe(cv);
  })();

  /* ---------------------------------------------------------------- Crosshair */
  function crosshair(head, trigger) {
    if (!head || !canHover || !gsap) return;
    trigger = trigger || head;
    trigger.classList.add('crosshair-on');
    if (trigger !== head) head.appendChild(document.querySelector('.work-head .cross').cloneNode(true));
    var H = head.querySelector('.cross-h'), V = head.querySelector('.cross-v'), box = head.querySelector('.cross-box'), lab = head.querySelector('.cross-label');
    function to(el, vars) {
      if (reduce) gsap.set(el, vars);
      else gsap.to(el, Object.assign({ duration: 0.22, ease: 'power3.out', overwrite: 'auto' }, vars));
    }
    function pad4(n) { return ('000' + Math.max(0, Math.round(n))).slice(-4); }
    // Keep the readout inside the header: flip above / left near the bottom / right edge.
    function place(lx, below, above, left) {
      var W = head.offsetWidth, Hh = head.offsetHeight, lw = lab.offsetWidth, lh = lab.offsetHeight;
      var px = lx + lw > W - 4 ? (left != null ? left - lw : W - 4 - lw) : lx;
      var py = below + lh > Hh - 4 ? above - lh : below;
      return { x: Math.max(4, px), y: Math.max(4, py) };
    }
    trigger.addEventListener('mousemove', function (e) {
      var p = local(head, e), pad = 8;
      var t = e.target.closest('[data-crosshair]');
      if (t && !head.contains(t)) t = null;
      if (t) {
        var tr = t.getBoundingClientRect();
        var bx = (tr.left - p.r.left) / p.k, by = (tr.top - p.r.top) / p.k, bw = tr.width / p.k, bh = tr.height / p.k;
        to(H, { y: by + bh / 2, opacity: 1 });
        to(V, { x: bx + bw / 2, opacity: 1 });
        to(box, { x: bx - pad, y: by - pad, width: bw + pad * 2, height: bh + pad * 2, opacity: 1 });
        lab.textContent = 'W ' + Math.round(bw) + ' × H ' + Math.round(bh);
        var labelY = trigger === head ? by + bh + pad + 6 : by - pad - 6 - lab.offsetHeight;
        var s = place(bx - pad, labelY, by - pad - 6);
        to(lab, { x: s.x, y: s.y, opacity: 1 });
      } else {
        to(H, { y: p.y, opacity: 1 });
        to(V, { x: p.x, opacity: 1 });
        to(box, { x: p.x - 10, y: p.y - 10, width: 20, height: 20, opacity: 0 });
        lab.textContent = 'X ' + pad4(p.x) + '  Y ' + pad4(p.y);
        var f = place(p.x + 14, p.y + 14, p.y - 14, p.x - 14);
        to(lab, { x: f.x, y: f.y, opacity: 1 });
      }
    });
    trigger.addEventListener('mouseleave', function () { [H, V, box, lab].forEach(function (el) { to(el, { opacity: 0 }); }); });
  }
  crosshair(document.querySelector('.work-head'));
  crosshair(document.querySelector('.hero'), document.querySelector('.lead'));

  /* ---------------------------------------------------------------- Decrypted text */
  var flickers = new WeakMap();
  function flicker(el, text) {
    var prev = flickers.get(el);
    if (prev) cancelAnimationFrame(prev);
    el.setAttribute('aria-label', text);
    el.style.height = '';
    el.style.overflow = '';
    if (reduce) { el.textContent = text; return; }
    // Scrambled glyphs are wider or narrower than the real letters, so a wrapping title would keep
    // changing its line count and shove the layout around. Hold it at the final text's height.
    el.textContent = text;
    var h = el.offsetHeight;
    if (h) { el.style.height = h + 'px'; el.style.overflow = 'hidden'; }
    var glyphs = '#%&@$/<>01X*', start = null;
    function step(now) {
      if (start === null) start = now;
      var k = Math.min(1, (now - start) / 360), frame = Math.floor((now - start) / 40), locked = Math.floor(k * text.length);
      el.textContent = k >= 1 ? text : text.split('').map(function (ch, i) {
        if (ch === ' ' || i < locked) return ch;
        return glyphs.charAt(Math.floor(rnd((i + 1) * 12.9898 + frame * 78.233) * glyphs.length));
      }).join('');
      if (k < 1) flickers.set(el, requestAnimationFrame(step));
      else { flickers.delete(el); el.style.height = ''; el.style.overflow = ''; }
    }
    flickers.set(el, requestAnimationFrame(step));
  }

  /* ---------------------------------------------------------------- Gallery + full screen */
  function gallery(pieces) {
    // Keep all published projects and fill missing video previews and remaining slots up to eight with Full HD studies.
    var studies = [
      { title: 'Copper braid', kind: 'Motion study', year: '2026', img: 'assets/work/study-5-hd.jpg', video: 'assets/work/study-5-grid.mp4', videoHd: 'assets/work/study-5-hd.mp4', placeholder: true, studyVideo: true },
      { title: 'Phase shift', kind: 'Motion study', year: '2026', img: 'assets/work/study-6-hd.jpg', video: 'assets/work/study-6-grid.mp4', videoHd: 'assets/work/study-6-hd.mp4', placeholder: true, studyVideo: true },
      { title: 'Soft contours', kind: 'Motion study', year: '2026', img: 'assets/work/study-7-hd.jpg', video: 'assets/work/study-7-grid.mp4', videoHd: 'assets/work/study-7-hd.mp4', placeholder: true, studyVideo: true },
      { title: 'Interlace', kind: 'Motion study', year: '2026', img: 'assets/work/study-8-hd.jpg', video: 'assets/work/study-8-grid.mp4', videoHd: 'assets/work/study-8-hd.mp4', placeholder: true, studyVideo: true },
      { title: 'Filament', kind: 'Motion study', year: '2026', img: 'assets/work/study-1-hd.jpg', video: 'assets/work/study-1-grid.mp4', videoHd: 'assets/work/study-1-hd.mp4', placeholder: true, studyVideo: true },
      { title: 'Wave field', kind: 'Motion study', year: '2026', img: 'assets/work/study-2-hd.jpg', video: 'assets/work/study-2-grid.mp4', videoHd: 'assets/work/study-2-hd.mp4', placeholder: true, studyVideo: true },
      { title: 'Petals', kind: 'Motion study', year: '2026', img: 'assets/work/study-3-hd.jpg', video: 'assets/work/study-3-grid.mp4', videoHd: 'assets/work/study-3-hd.mp4', placeholder: true, studyVideo: true },
      { title: 'Orbit', kind: 'Motion study', year: '2026', img: 'assets/work/study-4-hd.jpg', video: 'assets/work/study-4-grid.mp4', videoHd: 'assets/work/study-4-hd.mp4', placeholder: true, studyVideo: true }
    ];
    if (pieces.length) {
      var nextStudy = 0;
      pieces = pieces.map(function (piece) {
        if (piece.video) return Object.assign({}, piece);
        var study = studies[nextStudy % studies.length];
        nextStudy += 1;
        return Object.assign({}, piece, {
          img: study.img,
          video: study.video,
          videoHd: study.videoHd,
          studyVideo: true
        });
      });
      while (pieces.length < 8) {
        pieces.push(Object.assign({}, studies[nextStudy % studies.length]));
        nextStudy += 1;
      }
    }
    var PIECES = pieces.map(function (d, i) {
      d.n = String(i + 1).padStart(2, '0');
      var initials = d.title.replace(/[^A-Za-z0-9 ]/g, '').split(' ').map(function (w) { return w.charAt(0); }).join('').toUpperCase();
      d.code = 'EG-' + d.n + ' ' + initials;
      d.meta = 'CH ' + d.n + ' — ' + d.kind + ' — ' + d.year;
      return d;
    });

    var wall = document.querySelector('.gallery');
    var N = PIECES.length, openIdx = null;
    var sheet = document.querySelector('.sheet'), sheetBg = sheet.querySelector('.sheet-bg'), media = sheet.querySelector('.sheet-media'), mediaImg = media.querySelector('img');
    if (!N) {
      const empty = document.createElement('p');
      empty.className = 'body';
      empty.textContent = 'No work to display right now.';
      wall.replaceWith(empty);
      return;
    }
    if (N === 1) sheet.querySelector('.sheet-nav').style.display = 'none';
    var loops = new Map();
    var nearby = new Set();
    function syncLoops(stagger) {
      var order = 0;
      loops.forEach(function (player, index) {
        var visible = openIdx == null ? !reduce && nearby.has(index) : index === openIdx;
        var delay = stagger && visible ? 180 + order++ * 80 : 0;
        player.show(visible, delay);
      });
    }
    var range = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        var index = Number(entry.target.dataset.index);
        if (entry.isIntersecting) nearby.add(index);
        else nearby.delete(index);
      });
      syncLoops(false);
    });
    document.addEventListener('visibilitychange', function () {
      syncLoops(!document.hidden);
    });
    window.addEventListener('pageshow', function () {
      syncLoops(true);
    });
    var cards = PIECES.map(function (d, i) {
      var b = document.createElement('button');
      b.type = 'button';
      b.className = 'card';
      b.setAttribute('aria-label', 'Open ' + (d.placeholder ? 'placeholder ' : '') + d.title + ' full screen');
      if (d.placeholder) {
        var badge = document.createElement('span');
        badge.className = 'preview-label';
        badge.textContent = 'Placeholder';
        b.appendChild(badge);
      }
      var code = document.createElement('span');
      code.className = 'card-code';
      code.textContent = d.title;
      code.setAttribute('aria-hidden', 'true');
      var cardMedia = document.createElement('span');
      cardMedia.className = 'card-media';
      var cardImg = document.createElement('img');
      cardImg.alt = '';
      cardImg.draggable = false;
      cardImg.loading = 'lazy';
      cardImg.decoding = 'async';
      cardImg.src = d.img;
      cardMedia.appendChild(cardImg);
      if (d.video) {
        b.dataset.index = i;
        loops.set(i, createLoop(cardMedia, d));
        range.observe(b);
      }
      b.appendChild(code);
      b.appendChild(cardMedia);
      b.addEventListener('click', function () { open(i); });
      crosshair(b, cardMedia);
      return b;
    });

    // Keep catalog order. Leave two pairs instead of a trio and a lone tile.
    for (var start = 0; start < N;) {
      var remaining = N - start;
      var count = remaining === 4 || (N === 8 && start === 0) ? 2 : Math.min(3, remaining);
      var feature = -1;
      for (var j = 0; j < count; j++) {
        if (!PIECES[start + j].featured) continue;
        if (feature !== -1) { count = j; break; }
        feature = j;
      }
      var group = document.createElement('div');
      group.className = 'gallery-row';
      group.dataset.count = count;
      for (var k = 0; k < count; k++) {
        var card = cards[start + k];
        card.classList.toggle('featured', k === feature);
        group.appendChild(card);
      }
      wall.appendChild(group);
      start += count;
    }

    /* Full screen: the clicked card flies up to fill the screen; Back flies it home. */
    var closing = false;
    var page = document.querySelector('.page');
    function returnClip(i) {
      if (loops.has(i)) loops.get(i).move(cards[i].querySelector('.card-media'), false);
    }
    function fill(i, animate) {
      sheet.scrollTop = 0;
      var d = PIECES[i];
      mediaImg.src = d.img;
      media.classList.toggle('with-video', !!d.video);
      media.classList.toggle('study', !!d.studyVideo);
      if (loops.has(i)) loops.get(i).move(media, true);
      syncLoops();
      var desc = sheet.querySelector('.sheet-desc');
      desc.textContent = d.description || '';
      desc.hidden = !d.description;
      mediaImg.alt = 'Still for ' + d.title;
      sheet.querySelector('.sheet-code').textContent = d.code + ' · ' + d.n + ' / ' + N;
      sheet.querySelector('.sheet-meta').textContent = d.meta;
      sheet.querySelector('.facts').hidden = !d.year && !d.kind;
      sheet.querySelector('.fact-year').textContent = d.year || '';
      sheet.querySelector('.fact-kind').textContent = d.kind || '';
      var watch = sheet.querySelector('.sheet-watch');
      watch.hidden = !d.href;
      if (d.href) watch.href = d.href;
      flicker(sheet.querySelector('.sheet-title'), d.title);
      flicker(sheet.querySelector('.sheet-nav-title'), d.title);
      if (animate && gsap && !reduce) gsap.fromTo(mediaImg, { opacity: 0.4, scale: 1.04 }, { opacity: 1, scale: 1, duration: 0.3, ease: 'power3.out' });
    }
    function rectOf(i) { return cards[i].querySelector('.card-media').getBoundingClientRect(); }
    function open(i) {
      var from = rectOf(i);
      openIdx = i;
      fill(i, false);
      sheet.hidden = false;
      page.inert = true;
      if (lenis) lenis.stop();
      document.documentElement.style.overflow = 'hidden';
      sheet.querySelector('.sheet-back').focus({ preventScroll: true });
      if (!gsap || reduce) return;
      var to = media.getBoundingClientRect();
      gsap.fromTo(media,
        { x: from.left - to.left, y: from.top - to.top, scaleX: from.width / to.width, scaleY: from.height / to.height, transformOrigin: '0 0', borderRadius: 0 },
        { x: 0, y: 0, scaleX: 1, scaleY: 1, borderRadius: 10, duration: 0.6, ease: 'power3.inOut' });
      gsap.fromTo(sheetBg, { opacity: 0 }, { opacity: 1, duration: 0.3, ease: 'power2.out' });
      gsap.fromTo(sheet.querySelectorAll('[data-reveal]'), { opacity: 0, y: 12 }, { opacity: 1, y: 0, duration: 0.35, ease: 'power3.out', stagger: 0.04, delay: 0.35 });
    }
    function finishClose(i) {
      sheet.hidden = true;
      returnClip(i);
      page.inert = false;
      document.dispatchEvent(new Event('portfolio:resume'));
      closing = false;
      gsap && gsap.set([media, sheetBg].concat(Array.prototype.slice.call(sheet.querySelectorAll('[data-reveal]'))), { clearProps: 'all' });
      openIdx = null;
      syncLoops();
      if (lenis) lenis.start();
      document.documentElement.style.overflow = '';
      cards[i].focus({ preventScroll: true });
    }
    function close() {
      var i = openIdx;
      if (i == null || closing) return;
      closing = true;
      if (gsap) {
        gsap.killTweensOf([media, sheetBg, ...sheet.querySelectorAll('[data-reveal]')]);
        // Measure the resting box without losing an in-progress opening transform.
        var transform = media.style.transform;
        media.style.transform = 'none';
        var to = media.getBoundingClientRect();
        media.style.transform = transform;
      }
      var destination = rectOf(i);
      if (destination.bottom <= 0 || destination.top >= window.innerHeight) {
        cards[i].scrollIntoView({ block: 'center', behavior: 'instant' });
        if (lenis) lenis.reset();
      }
      if (!gsap || reduce) { finishClose(i); return; }
      var from = rectOf(i);
      gsap.to(sheet.querySelectorAll('[data-reveal]'), { opacity: 0, duration: 0.15 });
      gsap.to(sheetBg, { opacity: 0, duration: 0.35, delay: 0.15, ease: 'power2.in' });
      gsap.to(media, {
        x: from.left - to.left, y: from.top - to.top, scaleX: from.width / to.width, scaleY: from.height / to.height,
        transformOrigin: '0 0', borderRadius: 0, duration: 0.5, ease: 'power3.inOut',
        onComplete: function () { finishClose(i); }
      });
    }
    function step(dir) {
      if (N < 2 || openIdx == null || closing) return;
      returnClip(openIdx);
      openIdx = (openIdx + dir + N) % N;
      fill(openIdx, true);
    }
    sheet.querySelector('.sheet-back').addEventListener('click', close);
    sheet.querySelector('.sheet-prev').addEventListener('click', function () { step(-1); });
    sheet.querySelector('.sheet-next').addEventListener('click', function () { step(1); });
    sheet.addEventListener('keydown', function (e) {
      if (e.key === 'Escape') close();
      else if (e.key === 'ArrowLeft') step(-1);
      else if (e.key === 'ArrowRight') step(1);
    });

  }
})();
