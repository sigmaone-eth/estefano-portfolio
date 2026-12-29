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

  /* ---------------------------------------------------------------- Cursor grid */
  (function cursorGrid() {
    var cv = document.querySelector('.grid-canvas');
    if (!cv) return;
    // A small canvas that follows the cursor. Drawn on the CPU: at this size it is cheap, and it
    // avoids the graphics driver compiling shaders (a visible hitch) on the first mouse move.
    var ctx = cv.getContext('2d', { willReadFrequently: true }), size = 56, w = 0, radius = size * 3.5, box = radius * 2;
    cv.width = cv.height = box;
    var portrait = document.querySelector('.face-panel'), gridTop = 0;
    var x = 0, y = 0, lastMove = 0, frame = 0;
    var workButtonRow = document.querySelector('.hero-copy .cta-row');
    function alignGrid() {
      var portraitTop = portrait.getBoundingClientRect().top;
      gridTop = (portraitTop + window.scrollY) % size;
      // Align the resting button without moving the bio.
      workButtonRow.style.transform = '';
      if (window.matchMedia('(min-width: 1060px)').matches) {
        var bottom = workButtonRow.getBoundingClientRect().bottom - portraitTop;
        var shift = Math.ceil(bottom / size) * size - bottom;
        workButtonRow.style.transform = 'translateY(' + shift + 'px)';
      }
      if (frame) cancelAnimationFrame(frame);
      frame = 0;
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, box, box);
    }
    function draw() {
      frame = 0;
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, box, box);
      var age = performance.now() - lastMove;
      if (age >= 800) return;

      var left = Math.round(x - radius), upper = Math.round(y - radius);
      cv.style.transform = 'translate(' + left + 'px, ' + upper + 'px)';
      ctx.translate(-left, -upper);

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
      // Phones fire resize while scrolling as the address bar slides. Only a new width matters there.
      if (!canHover && w === window.innerWidth) return;
      w = window.innerWidth;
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
      else cv.hidden = true;
    }
    // A full-screen layer over the videos costs every frame, so it only exists while sparks fly.
    cv.hidden = true;
    zone.addEventListener('pointerdown', function (e) {
      var now = performance.now();
      for (var i = 0; i < 8; i++) sparks.push({ x: e.clientX, y: e.clientY, a: i / 8 * Math.PI * 2, start: now });
      if (!running) { running = true; size(); cv.hidden = false; requestAnimationFrame(frame); }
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
    var photo = panel.querySelector('.face-photo'), pixel = panel.querySelector('.face-pixel');
    function drawFacePixel() {
      if (!photo || !pixel || !photo.naturalWidth) return;
      var cut = document.createElement('canvas');
      cut.width = photo.naturalWidth;
      cut.height = photo.naturalHeight;
      var layer = cut.getContext('2d');
      layer.clip(new Path2D(document.querySelector('#portrait-cutout path').getAttribute('d')));
      layer.drawImage(photo, 0, 0);
      pixel.getContext('2d').drawImage(cut, 0, 0, pixel.width, pixel.height);
    }
    if (photo) {
      if (photo.complete) drawFacePixel();
      else photo.addEventListener('load', drawFacePixel, { once: true });
    }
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
        // No room above or below in a slim strip: read out beside the box instead.
        if (trigger === head && labelY + lab.offsetHeight > head.offsetHeight - 4 && by - pad - 6 - lab.offsetHeight < 4) {
          s = { x: bx + bw + pad + 10, y: by + (bh - lab.offsetHeight) / 2 };
        }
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
    // Each piece's Format decides its section, so the studio's existing field controls the grouping.
    var GROUPS = [
      // First, so web work wins over the other words: "Interactive website" stays here.
      { title: 'Web development', match: /\bweb/i },
      { title: 'Visuals' },
      { title: 'Audio reactive', match: /audio|sound|music/i },
      { title: 'Hand tracking', match: /hand|gesture/i },
      { title: 'Interactive', match: /interactive|lidar|sensor|kinect/i },
      { title: 'Live exhibitions', match: /exhibition|\blive\b|event/i }
    ];
    function isWeb(piece) { return groupOf(piece) === 0; }
    function groupOf(piece) {
      // A section picked in the studio wins over the guess from the format.
      var picked = GROUPS.findIndex(function (g) { return g.title === piece.section; });
      if (picked !== -1) return picked;
      var kind = piece.kind || '';
      var found = GROUPS.findIndex(function (g) { return g.match && g.match.test(kind); });
      return found === -1 ? 1 : found; // anything else is Visuals
    }
    // Sort by section first so Previous and Next follow the order on the page.
    pieces = GROUPS.reduce(function (sorted, g, index) {
      return sorted.concat(pieces.filter(function (piece) { return groupOf(piece) === index; }));
    }, []);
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
    // Load clips and warm their decoders a screen ahead, once the hero has loaded.
    // One at a time: starting several decoders in the same frame is a visible hitch.
    var ahead = new IntersectionObserver(function (entries) {
      var order = 0;
      entries.forEach(function (entry) {
        if (!entry.isIntersecting) return;
        ahead.unobserve(entry.target);
        setTimeout(loops.get(Number(entry.target.dataset.index)).prepare, order++ * 120);
      });
    }, { rootMargin: '100% 0px' });
    function watchAhead() {
      if (!reduce) cards.forEach(function (card) { if (card.dataset.index) ahead.observe(card); });
    }
    if (document.readyState === 'complete') setTimeout(watchAhead);
    else window.addEventListener('load', watchAhead, { once: true });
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

    var sections = GROUPS.map(function (g, index) {
      return { title: g.title, count: PIECES.filter(function (d) { return groupOf(d) === index; }).length };
    }).filter(function (s) { return s.count; });
    var first = 0;
    sections.forEach(function (s, index) {
      var section = document.createElement('section');
      section.className = 'gallery-group';
      if (sections.length > 1) {
        var heading = document.createElement('h3');
        heading.className = 'gallery-title';
        heading.id = 'gallery-group-' + index;
        heading.textContent = s.title;
        section.setAttribute('aria-labelledby', heading.id);
        heading.setAttribute('data-crosshair', '');
        var strip = document.createElement('div');
        strip.className = 'gallery-head';
        strip.appendChild(heading);
        strip.appendChild(document.querySelector('.work-head .cross').cloneNode(true));
        section.appendChild(strip);
        crosshair(strip);
      }
      layRows(section, first, first + s.count);
      wall.appendChild(section);
      first += s.count;
    });

    // Keep catalog order within a section. Leave two pairs instead of a trio and a lone tile.
    function layRows(section, start, end) { while (start < end) {
      var remaining = end - start;
      var count = remaining === 4 ? 2 : Math.min(3, remaining);
      var feature = -1;
      for (var j = 0; j < count; j++) {
        if (!PIECES[start + j].featured) continue;
        if (feature !== -1) { count = j; break; }
        feature = j;
      }
      var group = document.createElement('div');
      group.className = 'gallery-row';
      group.dataset.count = count;
      // A lone website tile is a grid of its own, so show all of it.
      group.classList.toggle('whole', count === 1 && isWeb(PIECES[start]));
      for (var k = 0; k < count; k++) {
        var card = cards[start + k];
        card.classList.toggle('featured', k === feature);
        group.appendChild(card);
      }
      section.appendChild(group);
      start += count;
    } }

    /* Full screen: the clicked card flies up to fill the screen; Back flies it home. */
    var closing = false;
    var page = document.querySelector('.page');
    function returnClip(i) {
      if (loops.has(i)) loops.get(i).move(cards[i].querySelector('.card-media'), false);
    }
    var soundBtn = sheet.querySelector('.sheet-sound');
    function setSound(on) {
      if (openIdx != null && loops.has(openIdx)) loops.get(openIdx).sound(on);
      soundBtn.setAttribute('aria-pressed', String(on));
      soundBtn.textContent = on ? 'Sound on' : 'Sound off';
    }
    soundBtn.addEventListener('click', function () { setSound(soundBtn.getAttribute('aria-pressed') !== 'true'); });
    function fill(i, animate) {
      sheet.scrollTop = 0;
      var d = PIECES[i];
      mediaImg.src = d.img;
      media.classList.toggle('with-video', !!d.video);
      media.classList.toggle('study', !!d.studyVideo);
      sheet.classList.toggle('wide', isWeb(d));
      if (loops.has(i)) loops.get(i).move(media, true);
      syncLoops();
      setSound(false);
      soundBtn.hidden = !(d.sound && d.video);
      var desc = sheet.querySelector('.sheet-desc');
      desc.textContent = d.description || '';
      desc.hidden = !d.description;
      mediaImg.alt = 'Still for ' + d.title;
      sheet.querySelector('.sheet-code').textContent = d.code + ' · ' + d.n + ' / ' + N;
      sheet.querySelector('.sheet-meta').textContent = d.meta;
      // Instagram gets the button; any other address gets its own row in the details.
      var site = d.href && !/^https:\/\/(www\.)?instagram\.com\//i.test(d.href);
      sheet.querySelector('.facts').hidden = !d.year && !d.kind && !site;
      var link = sheet.querySelector('.fact-link');
      link.hidden = !site;
      if (site) {
        link.querySelector('a').href = d.href;
        link.querySelector('a').textContent = new URL(d.href).hostname.replace(/^www\./, '') + ' ↗';
      }
      sheet.querySelector('.fact-year').textContent = d.year || '';
      sheet.querySelector('.fact-kind').textContent = d.kind || '';
      var watch = sheet.querySelector('.sheet-watch');
      watch.hidden = !d.href || site;
      if (!watch.hidden) watch.href = d.href;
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
      setSound(false);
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
      setSound(false);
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
