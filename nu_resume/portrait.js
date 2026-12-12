// Resume-page portrait: plays the ASCII wipe the first time the Resume panel
// opens in a browser session; after that the plain photo shows. Clicking the
// photo replays it.
(function () {
  var PLAYED_KEY = 'nu_resume_portrait_played';
  var panel = document.querySelector('.panel[data-panel="resume"]');
  var img = document.getElementById('portrait-src');
  var canvas = document.getElementById('portrait-canvas');
  var wrap = canvas && canvas.parentElement;
  var title = panel && panel.querySelector('.title-line');
  if (!panel || !img || !canvas || !window.PhotoAsciiWipe) return;

  var current = null;
  var loaded = img.complete && img.naturalWidth > 0;

  // Line the circle's top up with the top of the title's capital letters,
  // not the top of its line box. Measured from the live font, so it holds
  // whether Century Gothic or a fallback is rendering.
  function alignToCapHeight() {
    if (!title || !wrap) return;
    var cs = getComputedStyle(title);
    var m = document.createElement('canvas').getContext('2d');
    m.font = cs.fontWeight + ' ' + cs.fontSize + ' ' + cs.fontFamily;
    var cap = m.measureText('C');
    var fontAscent = cap.fontBoundingBoxAscent;
    var fontDescent = cap.fontBoundingBoxDescent;
    if (!fontAscent) return;
    var lineH = title.getBoundingClientRect().height;
    var halfLeading = (lineH - (fontAscent + fontDescent)) / 2;
    var offset = halfLeading + (fontAscent - cap.actualBoundingBoxAscent);
    wrap.style.setProperty('--portrait-offset', Math.max(0, offset).toFixed(2) + 'px');
  }

  function hasPlayed() {
    try { return sessionStorage.getItem(PLAYED_KEY) === '1'; } catch (e) { return false; }
  }
  function markPlayed() {
    try { sessionStorage.setItem(PLAYED_KEY, '1'); } catch (e) {}
  }

  function mount() {
    if (current) { current.stop(); current = null; }
    if (!loaded) return;
    current = window.PhotoAsciiWipe.create(canvas, img);
    current.start();
    markPlayed();
  }

  function showStill() {
    if (current) { current.stop(); current = null; }
    var ctx = canvas.getContext('2d');
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
  }

  function show() {
    if (!loaded) return;
    if (hasPlayed()) showStill(); else mount();
  }

  // While the wipe is running it handles its own click-to-replay; this
  // covers the still photo shown on later visits.
  canvas.addEventListener('click', function () { if (!current) mount(); });

  function onImgReady() {
    loaded = true;
    if (panel.classList.contains('is-active')) show();
  }
  if (loaded) onImgReady(); else img.addEventListener('load', onImgReady);

  alignToCapHeight();
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(alignToCapHeight);

  new MutationObserver(function () {
    if (panel.classList.contains('is-active')) {
      alignToCapHeight();
      show();
    } else if (current) {
      current.stop();
      current = null;
    }
  }).observe(panel, { attributes: true, attributeFilter: ['class'] });
})();
