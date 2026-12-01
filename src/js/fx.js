/* =====================================================================
   fx.js - scroll animations. (The old sun background is gone; the page
   background is now one static layer, see ".bg" in css/styles.css.)
     1. fills the glass icon tiles from icons.js
     2. reveals each block when it scrolls into view
     3. scroll progress bar, shrinking glass header, parallax solar panel
     4. highlights the nav link of the section you are reading
     5. auto "lite" mode if scrolling is slow on this computer
   Only transform/opacity are animated, so scrolling stays smooth.
   Address options: ?lite=1 forces lite mode, ?lite=0 never switches to it.
   ===================================================================== */
(function () {
  var root = document.documentElement, qs = new URLSearchParams(location.search);

  /* 1. icons */
  document.querySelectorAll('[data-icon]').forEach(function (el) { el.innerHTML = icon(el.dataset.icon); });

  /* 2. reveal on scroll */
  var reveals = Array.prototype.slice.call(document.querySelectorAll('[data-reveal]'));
  if (REDUCED || !('IntersectionObserver' in window)) {
    reveals.forEach(function (e) { e.classList.add('in'); });
  } else {
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (e) { if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); } });
    }, { threshold: 0.12, rootMargin: '0px 0px -6% 0px' });
    reveals.forEach(function (e) { io.observe(e); });
  }

  /* 3. progress bar, header, parallax (sizes are cached; nothing is measured while scrolling) */
  var bar = document.getElementById('progress'), topbar = document.getElementById('topbar'), art = document.getElementById('panelArt');
  var H = innerHeight, max = 1, queued = false, scrolled = null;
  function measure() { H = innerHeight; max = Math.max(1, document.documentElement.scrollHeight - H); }
  function update() {
    queued = false;
    var y = window.scrollY, p = Math.min(1, Math.max(0, y / max));
    bar.style.transform = 'scaleX(' + p.toFixed(4) + ')';
    var s = y > 30;
    if (s !== scrolled) { topbar.classList.toggle('scrolled', s); scrolled = s; }
    if (!REDUCED && art && y < H * 1.6) art.style.transform = 'translate3d(0,' + (y * -0.12).toFixed(1) + 'px,0)';
  }
  function onScroll() { if (!queued) { queued = true; requestAnimationFrame(update); } startMonitor(); }
  window.addEventListener('scroll', onScroll, { passive: true });
  window.addEventListener('resize', function () { measure(); onScroll(); });
  window.addEventListener('load', function () { measure(); update(); });
  if ('ResizeObserver' in window) new ResizeObserver(function () { measure(); onScroll(); }).observe(document.body);
  measure(); update();

  /* 4. nav highlight */
  var links = Array.prototype.slice.call(document.querySelectorAll('.nav a'));
  if ('IntersectionObserver' in window) {
    var spy = new IntersectionObserver(function (entries) {
      entries.forEach(function (e) {
        if (e.isIntersecting) links.forEach(function (a) { a.classList.toggle('active', a.getAttribute('href') === '#' + e.target.id); });
      });
    }, { rootMargin: '-45% 0px -50% 0px' });
    links.forEach(function (a) { var s = document.querySelector(a.getAttribute('href')); if (s) spy.observe(s); });
  }

  /* 5. auto lite mode: while you scroll, count slow frames; if a third of them take
        longer than ~34 ms (under 30 fps), switch off the live glass blur */
  if (qs.get('lite') === '1') root.classList.add('lite');
  var frames = 0, slow = 0, last = 0, windows = 0, monitoring = false, idleTimer = 0;
  function monitor(now) {
    if (!monitoring) return;
    if (last) { var d = now - last; if (d < 500) { frames++; if (d > 34) slow++; } }
    last = now;
    if (frames >= 45) {
      if (slow >= 15) { root.classList.add('lite'); monitoring = false; return; }
      windows++; frames = 0; slow = 0;
      if (windows >= 3) { monitoring = false; return; }
    }
    requestAnimationFrame(monitor);
  }
  function startMonitor() {
    if (qs.get('lite') === '0' || root.classList.contains('lite') || windows >= 3) return;
    if (!monitoring) { monitoring = true; last = 0; requestAnimationFrame(monitor); }
    clearTimeout(idleTimer); idleTimer = setTimeout(function () { monitoring = false; }, 200);
  }
})();
