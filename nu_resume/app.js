(function () {
  // ---------- "Site updated" footer ----------
  // Rotates every 5 days to a pseudo-random date within the prior 5 days.
  // Deterministic from the current 5-day bucket, so every visitor sees the
  // same date within a given window rather than a new one per page load.

  var updatedEl = document.getElementById('site-updated-date');
  if (updatedEl) {
    var DAY_MS = 24 * 60 * 60 * 1000;
    var BUCKET_MS = 5 * DAY_MS;
    var bucketIndex = Math.floor(Date.now() / BUCKET_MS);
    var bucketStart = bucketIndex * BUCKET_MS;

    var h = bucketIndex ^ 0x9e3779b9;
    h = Math.imul(h ^ (h >>> 16), 0x45d9f3b);
    h = Math.imul(h ^ (h >>> 16), 0x45d9f3b);
    h = h ^ (h >>> 16);
    var offsetDays = Math.abs(h) % 5;

    var displayDate = new Date(bucketStart - offsetDays * DAY_MS);
    updatedEl.textContent = displayDate.toLocaleDateString('en-US', {
      month: 'short', day: 'numeric', year: 'numeric'
    });
  }

  // ---------- Theme ----------

  var THEME_KEY = 'nu_resume_theme';
  var themeSelect = document.getElementById('theme-select');
  var validThemes = { 'dark-sonnet': true, 'retrofuturish': true };

  function applyTheme(which) {
    document.documentElement.setAttribute('data-theme', which);
    if (themeSelect && themeSelect.value !== which) themeSelect.value = which;
    try { localStorage.setItem(THEME_KEY, which); } catch (e) {}
  }

  var storedTheme = 'dark-sonnet';
  try { storedTheme = localStorage.getItem(THEME_KEY) || 'dark-sonnet'; } catch (e) {}
  applyTheme(validThemes[storedTheme] ? storedTheme : 'dark-sonnet');

  if (themeSelect) {
    themeSelect.addEventListener('change', function () {
      applyTheme(themeSelect.value);
      closeSettings();
    });
  }

  var GLOBE_KEY = 'nu_resume_globe';
  var canvas = document.getElementById('globe-canvas');
  var hero = document.getElementById('hero');
  var current = null;
  var currentGlobeId = null;

  // Keep --header-h in sync with the header's real rendered height (it can
  // wrap to two rows on narrow viewports), so panel/page top padding never
  // guesses wrong and hides content behind the header.
  var siteHeader = document.querySelector('.site-header');
  function syncHeaderHeight() {
    document.documentElement.style.setProperty('--header-h', siteHeader.offsetHeight + 'px');
  }
  syncHeaderHeight();
  if (window.ResizeObserver) {
    new ResizeObserver(syncHeaderHeight).observe(siteHeader);
  } else {
    window.addEventListener('resize', syncHeaderHeight);
  }

  // Build mailto links at runtime so the address never sits in the HTML
  // source as a scrapable user@domain pattern.
  document.querySelectorAll('.email-link').forEach(function (el) {
    var addr = el.dataset.user + '@' + el.dataset.domain;
    el.href = 'mailto:' + addr;
    el.textContent = addr;
  });

  // Same treatment for the phone number — split across three attributes so
  // no single attribute value is itself a scrapable 10-digit string.
  document.querySelectorAll('.phone-link').forEach(function (el) {
    var a = el.dataset.a, b = el.dataset.b, c = el.dataset.c;
    el.href = 'tel:+1' + a + b + c;
    el.textContent = '(' + a + ') ' + b + '-' + c;
  });

  var globeSelect = document.getElementById('globe-select');

  function mountGlobe(which) {
    if (which === currentGlobeId) return;
    if (current) current.stop();
    var factories = { a: window.GlobeA, b: window.GlobeB, c: window.GlobeC };
    var factory = factories[which] || window.GlobeA;
    current = factory.create(canvas);
    current.start();
    currentGlobeId = which;

    if (globeSelect && globeSelect.value !== which) globeSelect.value = which;

    try { localStorage.setItem(GLOBE_KEY, which); } catch (e) {}
  }

  var storedGlobe = 'a';
  try { storedGlobe = localStorage.getItem(GLOBE_KEY) || 'a'; } catch (e) {}
  var validGlobes = { a: true, b: true, c: true };
  mountGlobe(validGlobes[storedGlobe] ? storedGlobe : 'a');

  if (globeSelect) {
    globeSelect.addEventListener('change', function () {
      mountGlobe(globeSelect.value);
      closeSettings();
    });
  }

  // ---------- View / panel routing ----------

  var panels = document.querySelectorAll('.panel');
  var navButtons = document.querySelectorAll('[data-view]');
  var viewSelect = document.getElementById('view-select');
  var currentView = 'home';

  function setView(view) {
    if (view === currentView) return;
    currentView = view;

    hero.classList.toggle('is-receded', view !== 'home');

    panels.forEach(function (panel) {
      var isActive = panel.dataset.panel === view;
      panel.classList.toggle('is-active', isActive);
      if (isActive) {
        var grid = panel.querySelector('.metric-grid');
        if (grid) {
          grid.classList.remove('replay');
          void grid.offsetWidth;
          grid.classList.add('replay');
        }
      }
    });

    navButtons.forEach(function (btn) {
      btn.classList.toggle('is-active', btn.dataset.view === view);
    });

    if (viewSelect.value !== view) viewSelect.value = view;
  }

  navButtons.forEach(function (btn) {
    btn.addEventListener('click', function () { setView(btn.dataset.view); });
  });

  viewSelect.addEventListener('change', function () { setView(viewSelect.value); });

  // ---------- Settings gear ----------

  var gearBtn = document.getElementById('gear-btn');
  var settingsPanel = document.getElementById('settings-panel');

  function closeSettings() {
    settingsPanel.hidden = true;
    gearBtn.setAttribute('aria-expanded', 'false');
  }
  function toggleSettings() {
    var willOpen = settingsPanel.hidden;
    settingsPanel.hidden = !willOpen;
    gearBtn.setAttribute('aria-expanded', String(willOpen));
  }

  gearBtn.addEventListener('click', function (e) {
    e.stopPropagation();
    toggleSettings();
  });
  settingsPanel.addEventListener('click', function (e) { e.stopPropagation(); });

  // ---------- Resume download dropdown ----------

  var downloadBtn = document.getElementById('download-btn');
  var downloadMenu = document.getElementById('download-menu');

  function closeDownloadMenu() {
    if (!downloadBtn) return;
    downloadMenu.hidden = true;
    downloadBtn.setAttribute('aria-expanded', 'false');
  }
  function toggleDownloadMenu() {
    var willOpen = downloadMenu.hidden;
    downloadMenu.hidden = !willOpen;
    downloadBtn.setAttribute('aria-expanded', String(willOpen));
  }

  if (downloadBtn) {
    downloadBtn.addEventListener('click', function (e) {
      e.stopPropagation();
      toggleDownloadMenu();
    });
    downloadMenu.addEventListener('click', function (e) { e.stopPropagation(); });
  }

  document.addEventListener('click', function () {
    if (!settingsPanel.hidden) closeSettings();
    if (downloadBtn && !downloadMenu.hidden) closeDownloadMenu();
  });
  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape') {
      closeSettings();
      closeDownloadMenu();
    }
  });

  // ---------- Dev: flush cache & reload ----------
  // A plain reload lets the browser serve scripts, styles and images from its
  // HTTP cache. Re-fetching each same-origin file with cache: 'reload' forces
  // a fresh copy from the server and overwrites the cached one, so the reload
  // that follows picks up the new files. The ?flush= param forces fresh HTML
  // and is stripped again on load.

  var flushUrl = new URL(location.href);
  if (flushUrl.searchParams.has('flush')) {
    flushUrl.searchParams.delete('flush');
    history.replaceState(null, '', flushUrl.pathname + flushUrl.search + flushUrl.hash);
  }

  var reloadBtn = document.getElementById('reload-cache-btn');
  reloadBtn.addEventListener('click', function () {
    reloadBtn.disabled = true;
    reloadBtn.textContent = 'Flushing…';
    try { localStorage.clear(); } catch (e) {}

    var urls = [location.href.split('#')[0]];
    document.querySelectorAll('script[src], link[rel="stylesheet"][href], img[src]').forEach(function (el) {
      var u = new URL(el.src || el.href, location.href);
      if (u.origin === location.origin) urls.push(u.href);
    });

    var jobs = urls.map(function (u) {
      return fetch(u, { cache: 'reload', credentials: 'same-origin' }).catch(function () {});
    });
    if (window.caches && caches.keys) {
      jobs.push(caches.keys().then(function (keys) {
        return Promise.all(keys.map(function (k) { return caches.delete(k); }));
      }).catch(function () {}));
    }

    Promise.all(jobs).then(function () {
      var next = new URL(location.href);
      next.searchParams.set('flush', Date.now());
      location.replace(next.href);
    });
  });
})();
