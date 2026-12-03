// the hero entrance is a css animation. if a browser pauses it (background tab),
// finish it so the first screen never stays empty.
(function () {
  function finish() {
    document.querySelectorAll('.hero .enter').forEach(function (el) { el.classList.add('in'); });
  }
  setTimeout(finish, 1300);
  document.addEventListener('visibilitychange', function () { if (!document.hidden) finish(); });
  window.addEventListener('pageshow', function (e) { if (e.persisted) finish(); });
})();

(function () {
  var reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  var style = document.createElement('style');
  style.textContent =
    '#page-fade{position:fixed;inset:0;z-index:2147483647;background:#000;opacity:1;transition:opacity 0.38s ease;pointer-events:none;}' +
    '#page-fade.done{opacity:0;}' +
    '#page-fade.lock{pointer-events:auto;}';
  document.head.appendChild(style);

  // the overlay only covers the page when leaving it, never on load
  var overlay = document.createElement('div');
  overlay.id = 'page-fade';
  overlay.className = 'done';
  overlay.style.display = 'none';
  document.body.appendChild(overlay);
  window.addEventListener('pageshow', function (e) {
    if (e.persisted) { overlay.style.display = 'none'; overlay.classList.add('done'); overlay.classList.remove('lock'); }
  });

  overlay.addEventListener('transitionend', function () {
    if (overlay.classList.contains('done')) overlay.style.display = 'none';
  });

  if (reduceMotion) {
    overlay.style.display = 'none';
    return;
  }


  document.addEventListener('click', function (e) {
    if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;

    var a = e.target.closest('a');
    if (!a) return;

    var href = a.getAttribute('href');
    if (!href) return;

    var url = new URL(a.href, location.href);
    if (url.origin !== location.origin) return;

    if (url.pathname === location.pathname) return;

    e.preventDefault();
    overlay.style.display = 'block';
    void overlay.offsetWidth; // start the fade from transparent
    overlay.classList.remove('done');
    overlay.classList.add('lock');
    setTimeout(function () { location.href = url.href; }, 380);
  });
})();
// full view: click a photo to see it whole, click anywhere or press escape to close
(function () {
  var shots = document.querySelectorAll('img.shot');
  if (!shots.length) return;

  var view = document.createElement('div');
  view.className = 'view';
  view.setAttribute('role', 'dialog');
  view.setAttribute('aria-modal', 'true');
  view.hidden = true;
  var img = document.createElement('img');
  view.appendChild(img);
  document.body.appendChild(view);

  var last = null;

  function open(shot) {
    last = shot;
    img.src = shot.currentSrc || shot.src;
    img.alt = shot.alt;
    view.setAttribute('aria-label', shot.alt || 'photo');
    view.hidden = false;
    document.documentElement.classList.add('viewing');
    void view.offsetWidth; // start the fade from transparent
    view.classList.add('on');
    // if the browser stalls the fade, finish it so the photo is never left half-visible
    setTimeout(function () { if (view.classList.contains('on')) view.style.transition = 'none'; }, 300);
    view.tabIndex = -1;
    view.focus();
  }

  function close() {
    if (view.hidden) return;
    view.style.transition = '';
    view.classList.remove('on');
    document.documentElement.classList.remove('viewing');
    setTimeout(function () { view.hidden = true; img.removeAttribute('src'); }, 250);
    if (last) last.focus();
  }

  shots.forEach(function (shot) {
    shot.tabIndex = 0;
    shot.setAttribute('role', 'button');
    shot.addEventListener('click', function () { open(shot); });
    shot.addEventListener('keydown', function (e) {
      if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); open(shot); }
    });
  });

  view.addEventListener('click', close);
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape') close(); });
})();

// journey teaser: hold the route back, then draw it once when the map scrolls into view.
// without js, or with reduced motion, it simply shows fully drawn.
(function () {
  var teaser = document.querySelector('.journey');
  if (!teaser || !('IntersectionObserver' in window)) return;
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  teaser.classList.add('wait');
  var seen = new IntersectionObserver(function (entries) {
    if (!entries[0].isIntersecting) return;
    seen.disconnect();
    setTimeout(function () { teaser.classList.add('drawn'); }, 60); // a beat after it settles in view
  }, { threshold: 0.4 });
  seen.observe(teaser);
})();
