// ASCII wipe: a character grid of the photo, flattened into one reading-order
// sequence (row by row, left to right). Two erasure fronts start at the very
// first and very last character and advance toward each other, one character
// at a time; each erased character reveals the real photo underneath at that
// cell. The fronts meet in the middle, at which point the photo is fully
// revealed. Click to replay.
window.PhotoAsciiWipe = (function () {
  const CELL_CSS = 8;
  const RAMP = ' .:-=+*#%@';
  const BG = '#0a0a0f';
  const HOLD_MS = 1500;
  const DURATION_MS = 2800;

  // Dark Sonnet: characters run a hot gradient (ember red in the shadows,
  // orange midtones, amber highlights) on near-black, pulsing gently while
  // the wipe plays. Retrofuturish: theme-colored characters on the theme
  // background, luminance inverted so dark-on-light still reads as a positive.
  const HOT_STOPS = [
    [0.00, [110, 20, 10]],
    [0.45, [220, 70, 15]],
    [0.75, [255, 130, 30]],
    [1.00, [255, 200, 90]],
  ];
  const PULSE_HZ = 0.9;

  function hotColor(v) {
    for (let i = 1; i < HOT_STOPS.length; i++) {
      const [p1, c1] = HOT_STOPS[i];
      if (v <= p1) {
        const [p0, c0] = HOT_STOPS[i - 1];
        const t = (v - p0) / (p1 - p0);
        return [0, 1, 2].map(k => Math.round(c0[k] + (c1[k] - c0[k]) * t)).join(',');
      }
    }
    return HOT_STOPS[HOT_STOPS.length - 1][1].join(',');
  }

  function themeStyle() {
    const root = document.documentElement;
    if (root.getAttribute('data-theme') !== 'retrofuturish') {
      return { bg: BG, hot: true, invert: false, maxAlpha: 0.75 };
    }
    const cs = getComputedStyle(root);
    return {
      bg: cs.getPropertyValue('--bg').trim(),
      rgb: cs.getPropertyValue('--accent-rgb').trim(),
      invert: true,
      maxAlpha: 0.9,
    };
  }

  function create(canvas, image) {
    const ctx = canvas.getContext('2d');
    const W = canvas.width, H = canvas.height;
    // Canvases drawn at 2x for retina keep the same 8 CSS px cell size.
    const cssW = canvas.getBoundingClientRect().width || W;
    const CELL = CELL_CSS * (W / cssW);
    let cells = [];
    let rafId = null, running = false, startTS = 0;

    function sampleCells() {
      const off = document.createElement('canvas');
      off.width = W; off.height = H;
      const octx = off.getContext('2d');
      octx.drawImage(image, 0, 0, W, H);
      const data = octx.getImageData(0, 0, W, H).data;

      cells = [];
      for (let y = 0; y < H; y += CELL) {
        for (let x = 0; x < W; x += CELL) {
          const cx = Math.min(W - 1, x + CELL / 2) | 0;
          const cy = Math.min(H - 1, y + CELL / 2) | 0;
          const i = (cy * W + cx) * 4;
          if (data[i + 3] < 10) continue;
          const lum = (0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2]) / 255;
          cells.push({ x: x + CELL / 2, y: y + CELL / 2, lum });
        }
      }
    }

    function render(ts) {
      if (!running) return;
      if (!startTS) startTS = ts;
      const elapsed = ts - startTS;
      const total = cells.length;
      const wipeElapsed = Math.max(0, elapsed - HOLD_MS);
      const frac = Math.min(1, wipeElapsed / DURATION_MS);
      const erased = Math.floor(frac * total);
      const loCount = Math.ceil(erased / 2);
      const hiCount = erased - loCount;
      const hiStart = total - hiCount;
      const style = themeStyle();

      ctx.clearRect(0, 0, W, H);
      ctx.drawImage(image, 0, 0, W, H);

      ctx.font = `${CELL * 1.25}px monospace`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';

      for (let i = loCount; i < hiStart; i++) {
        const c = cells[i];
        ctx.fillStyle = style.bg;
        ctx.fillRect(c.x - CELL / 2, c.y - CELL / 2, CELL, CELL);
        const v = style.invert ? 1 - c.lum : c.lum;
        const ch = RAMP[Math.min(RAMP.length - 1, Math.floor(v * RAMP.length))];
        if (ch !== ' ') {
          const toned = Math.pow(v, 1.4);
          let alpha = Math.min(style.maxAlpha, toned * 0.75 + 0.12);
          let rgb = style.rgb;
          if (style.hot) {
            // Diagonal wave: each cell's phase follows its position, so the
            // glow rolls across the grid instead of the whole thing blinking.
            const phase = ((c.x + c.y) / (W + H)) * Math.PI * 2;
            const p = 0.5 + 0.5 * Math.sin((elapsed / 1000) * Math.PI * 2 * PULSE_HZ - phase);
            alpha *= 0.7 + 0.3 * p;
            rgb = hotColor(Math.max(0, Math.min(1, v + 0.12 * (p - 0.5))));
          }
          ctx.fillStyle = `rgba(${rgb},${alpha})`;
          ctx.fillText(ch, c.x, c.y);
        }
      }

      if (frac >= 1) {
        rafId = null;
        return;
      }
      rafId = requestAnimationFrame(render);
    }

    function replay() {
      startTS = 0;
      if (running && !rafId) rafId = requestAnimationFrame(render);
    }

    function onClick() { replay(); }

    function start() {
      if (running) return;
      running = true;
      sampleCells();
      canvas.addEventListener('click', onClick);
      rafId = requestAnimationFrame(render);
    }

    function stop() {
      running = false;
      if (rafId) cancelAnimationFrame(rafId);
      rafId = null;
      canvas.removeEventListener('click', onClick);
    }

    return { start, stop };
  }

  return { create };
})();
