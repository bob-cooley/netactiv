// Lava lamp button artwork with a small procedural lava animation in the glass.
//
// The wax is a handful of "metaballs": soft blobs whose fields add up, so blobs merge
// when they meet and pinch apart when they separate. Heat near the bottom makes a blob
// rise; it cools near the top and sinks. The field is drawn on a tiny grid (about 2,000
// points) and the browser smooths it up to size, so each frame costs very little.
//
// Runs only while the plug is on, the main screen is showing and the page is visible.
// Off: the last frame stays frozen, shaded grey and darker (see .lava-glass.off in app.css).

const GW = 40, GH = 52;          // grid size (glass box is about 1.3 times taller than wide)
const FPS = 30;
const TOP_HALF = 0.237;           // half-width of the glass at the top, as a share of the box width

const WAX_EDGE = [205, 32, 12];   // deep red at the edges of the wax
const WAX_CORE = [255, 150, 32];  // orange where the wax is thick
const LIQUID = [255, 140, 60];    // warm, mostly clear liquid

const smooth = (a, b, v) => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
const halfWidth = (y) => TOP_HALF + (0.5 - TOP_HALF) * y; // the glass widens toward the bottom

function makeBlobs() {
  const blobs = [];
  for (let i = 0; i < 7; i++) {
    blobs.push({
      x: 0.35 + Math.random() * 0.3,
      y: 0.3 + Math.random() * 0.65,
      r: 0.075 + Math.random() * 0.06,
      vy: 0,
      heat: Math.random(),
      phase: Math.random() * Math.PI * 2,
    });
  }
  return blobs;
}

function step(blobs, dt, t) {
  for (const b of blobs) {
    // Heat up near the bottom, cool near the top, at a pace that differs a little per blob.
    const target = b.y > 0.8 ? 1 : b.y < 0.25 ? 0 : b.heat;
    b.heat += (target - b.heat) * dt * (0.35 + b.r);
    // Warm wax rises (y gets smaller), cool wax sinks. Drag keeps it slow and syrupy.
    b.vy += (0.5 - b.heat) * 0.05 * dt;
    b.vy *= Math.pow(0.35, dt);
    b.y = Math.min(1.02, Math.max(0.06, b.y + b.vy * dt * 6));
    // A gentle sideways sway, kept inside the narrowing glass.
    const sway = Math.sin(t * 0.25 + b.phase) * 0.12;
    const room = Math.max(0, halfWidth(b.y) - b.r * 0.7);
    b.x += ((0.5 + sway * room / 0.5) - b.x) * dt * 0.3;
    b.x = Math.min(0.5 + room, Math.max(0.5 - room, b.x));
  }
}

function render(ctx, img, blobs) {
  const d = img.data;
  const aspect = GH / GW;
  for (let gy = 0; gy < GH; gy++) {
    const y = (gy + 0.5) / GH;
    // A pool of melted wax that always sits on the bottom.
    const pool = 0.012 / Math.max(0.0004, Math.pow(Math.max(0, 1.05 - y), 2));
    for (let gx = 0; gx < GW; gx++) {
      const x = (gx + 0.5) / GW;
      let v = pool;
      for (const b of blobs) {
        const dx = (x - b.x), dy = (y - b.y) * aspect;
        v += (b.r * b.r) / (dx * dx + dy * dy + 1e-5);
      }
      const a = smooth(0.85, 1.15, v);              // wax coverage, soft at the edge
      const core = smooth(1.2, 3.0, v);             // thicker wax is lighter orange
      const la = 0.10 + 0.22 * y;                   // liquid glows more near the heater
      const A = a + la * (1 - a);
      const i = (gy * GW + gx) * 4;
      for (let c = 0; c < 3; c++) {
        const wax = WAX_EDGE[c] + (WAX_CORE[c] - WAX_EDGE[c]) * core;
        d[i + c] = (wax * a + LIQUID[c] * la * (1 - a)) / A;
      }
      d[i + 3] = A * 255;
    }
  }
  ctx.putImageData(img, 0, 0);
}

export function lavaLamp() {
  const canvas = document.createElement("canvas");
  canvas.width = GW; canvas.height = GH;
  const glass = document.createElement("div");
  glass.className = "lava-glass";
  glass.append(canvas);
  const art = document.createElement("img");
  art.className = "lava-art";
  art.src = "art/lava-lamp.png";
  art.alt = "";
  const node = document.createElement("div");
  node.className = "lava-lamp";
  node.append(glass, art);

  const ctx = canvas.getContext("2d");
  const img = ctx.createImageData(GW, GH);
  const blobs = makeBlobs();
  let t = 0;
  for (let i = 0; i < 400; i++) { step(blobs, 1 / FPS, t); t += 1 / FPS; } // settle into a natural shape
  render(ctx, img, blobs);

  let on = false, visible = true, raf = 0, last = 0;
  const shouldRun = () => on && visible && document.visibilityState === "visible" && !document.body.classList.contains("has-overlay");

  function frame(now) {
    raf = 0;
    if (!shouldRun()) return;              // stop; the last frame stays on screen
    const dt = last ? Math.min(0.1, (now - last) / 1000) : 1 / FPS;
    if (!last || dt >= 1 / FPS - 0.004) {
      last = now;
      t += dt;
      step(blobs, dt, t);
      render(ctx, img, blobs);
    }
    raf = requestAnimationFrame(frame);
  }
  function kick() {
    if (shouldRun() && !raf) { last = 0; raf = requestAnimationFrame(frame); }
  }

  document.addEventListener("visibilitychange", kick);
  window.addEventListener("hashchange", () => setTimeout(kick, 300)); // after a full view closes
  new IntersectionObserver((e) => { visible = e[0].isIntersecting; kick(); }).observe(node);

  return {
    node,
    setOn(v) {
      on = !!v;
      glass.classList.toggle("off", !on);
      kick();
    },
  };
}
