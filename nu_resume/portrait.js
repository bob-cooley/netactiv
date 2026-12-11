// Resume-page portrait: plays the ASCII wipe each time the Resume panel opens.
(function () {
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

  function mount() {
    if (current) { current.stop(); current = null; }
    if (!loaded) return;
    current = window.PhotoAsciiWipe.create(canvas, img);
    current.start();
  }

  function onImgReady() {
    loaded = true;
    if (panel.classList.contains('is-active')) mount();
  }
  if (loaded) onImgReady(); else img.addEventListener('load', onImgReady);

  alignToCapHeight();
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(alignToCapHeight);

  new MutationObserver(function () {
    if (panel.classList.contains('is-active')) {
      alignToCapHeight();
      mount();
    } else if (current) {
      current.stop();
      current = null;
    }
  }).observe(panel, { attributes: true, attributeFilter: ['class'] });
})();
