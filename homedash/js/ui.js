// Small shared helpers: element builder, icons, confirm dialog, toast, throttle, hold-to-repeat, color math.

export function el(tag, attrs = {}, ...children) {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v == null || v === false) continue;
    if (k === "class") node.className = v;
    else if (k === "html") node.innerHTML = v;
    else if (k.startsWith("on")) node.addEventListener(k.slice(2), v);
    else node.setAttribute(k, v === true ? "" : v);
  }
  for (const c of children.flat()) {
    if (c == null || c === false) continue;
    node.append(c.nodeType ? c : document.createTextNode(c));
  }
  return node;
}

const svg = (body, vb = "0 0 24 24") =>
  `<svg viewBox="${vb}" aria-hidden="true" focusable="false" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${body}</svg>`;

export const ICONS = {
  expand: svg('<path d="M14 4h6v6M10 20H4v-6M20 4l-7 7M4 20l7-7"/>'),
  back: svg('<path d="M15 18l-6-6 6-6"/>'),
  power: svg('<path d="M12 3v9"/><path d="M6.4 6.6a8 8 0 1 0 11.2 0"/>'),
  up: svg('<path d="M6 15l6-6 6 6"/>'),
  down: svg('<path d="M6 9l6 6 6-6"/>'),
  left: svg('<path d="M15 6l-6 6 6 6"/>'),
  right: svg('<path d="M9 6l6 6-6 6"/>'),
  tv: svg('<rect x="3" y="5" width="18" height="12" rx="2"/><path d="M8 21h8M12 17v4"/>'),
  record: svg('<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="3"/><circle cx="12" cy="12" r="0.6" fill="currentColor"/>'),
  bed: svg('<path d="M3 18V7M3 14h18v4M21 14v-2a3 3 0 0 0-3-3h-7v5"/><circle cx="7" cy="11" r="1.6"/>'),
  playPause: svg('<path d="M4 6v12l7-6z" fill="currentColor"/><path d="M15 6v12M20 6v12"/>'),
  mute: svg('<path d="M4 9v6h4l5 4V5L8 9z"/><path d="M17 9l4 6M21 9l-4 6"/>'),
  speaker: svg('<path d="M4 9v6h4l5 4V5L8 9z"/><path d="M16.5 8.5a5 5 0 0 1 0 7"/>'),
  plus: svg('<path d="M12 5v14M5 12h14"/>'),
  minus: svg('<path d="M5 12h14"/>'),
  menu: svg('<path d="M15 6l-6 6 6 6"/>'),
  home: svg('<rect x="4" y="6" width="16" height="10" rx="1.5"/><path d="M9 19h6"/>'),
  close: svg('<path d="M6 6l12 12M18 6L6 18"/>'),
  check: svg('<path d="M5 12l5 5 9-10"/>'),
  // Blacklight: a tube with rays.
  blacklight: svg('<rect x="3" y="9.5" width="18" height="5" rx="2.5"/><path d="M7 4.5v2.5M12 3.5v3.5M17 4.5v2.5M7 17v2.5M12 17v3.5M17 17v2.5"/>'),
  bulb: svg('<path d="M9 18h6M10 21h4"/><path d="M12 3a6 6 0 0 0-3.5 10.9c.6.5 1 1.2 1 2.1h5c0-.9.4-1.6 1-2.1A6 6 0 0 0 12 3z"/>'),
};

export function icon(name) {
  return el("span", { class: "icon", html: ICONS[name] });
}

// ---- confirm dialog ----
export function confirmDialog({ title, message, ok = "OK", cancel = "Cancel" }) {
  return new Promise((resolve) => {
    const dlg = el("dialog", { class: "dialog", "aria-labelledby": "dlg-title" },
      el("h2", { id: "dlg-title" }, title),
      el("p", {}, message),
      el("div", { class: "dialog-actions" },
        el("button", { class: "btn", value: "cancel", onclick: () => close(false) }, cancel),
        el("button", { class: "btn btn-primary", value: "ok", onclick: () => close(true) }, ok)));
    function close(v) {
      dlg.close();
      dlg.remove();
      resolve(v);
    }
    dlg.addEventListener("cancel", (e) => { e.preventDefault(); close(false); });
    document.body.append(dlg);
    dlg.showModal();
    dlg.querySelector(".btn-primary").focus();
  });
}

// ---- toast ----
let toastTimer;
export function toast(msg) {
  let t = document.getElementById("toast");
  if (!t) {
    t = el("div", { id: "toast", class: "toast", role: "status", "aria-live": "polite" });
    document.body.append(t);
  }
  t.textContent = msg;
  t.classList.add("show");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.classList.remove("show"), 3500);
}

// Runs fn, shows a toast on failure. Returns fn's result or undefined.
export async function attempt(fn, what) {
  try {
    return await fn();
  } catch (e) {
    toast((what ? what + " failed: " : "") + (e.message || e));
  }
}

// Leading + trailing throttle.
export function throttle(fn, ms) {
  let last = 0, timer = null, pending = null;
  return (...args) => {
    const now = Date.now();
    pending = args;
    if (now - last >= ms) {
      last = now;
      fn(...pending);
      pending = null;
    } else if (!timer) {
      timer = setTimeout(() => {
        timer = null;
        last = Date.now();
        if (pending) fn(...pending);
        pending = null;
      }, ms - (now - last));
    }
  };
}

// Press runs fn once; holding repeats it.
export function holdRepeat(button, fn, { delay = 450, every = 150 } = {}) {
  let t1, t2;
  const stop = () => { clearTimeout(t1); clearInterval(t2); button.classList.remove("pressed"); };
  button.addEventListener("pointerdown", (e) => {
    e.preventDefault();
    button.classList.add("pressed");
    fn();
    t1 = setTimeout(() => { t2 = setInterval(fn, every); }, delay);
  });
  ["pointerup", "pointerleave", "pointercancel"].forEach((ev) => button.addEventListener(ev, stop));
  button.addEventListener("keydown", (e) => {
    if (e.key === "Enter" || e.key === " ") { e.preventDefault(); fn(); }
  });
}

// ---- color math (display only) ----
export function hsvToRgb(h, s, v) {
  const f = (n) => {
    const k = (n + h / 60) % 6;
    return v - v * s * Math.max(0, Math.min(k, 4 - k, 1));
  };
  return [f(5), f(3), f(1)].map((x) => Math.round(x * 255));
}

// Approximate color of white light at a given temperature, for on-screen swatches only.
export function kelvinToRgb(k) {
  const t = k / 100;
  let r, g, b;
  if (t <= 66) {
    r = 255;
    g = 99.47 * Math.log(t) - 161.12;
    b = t <= 19 ? 0 : 138.52 * Math.log(t - 10) - 305.04;
  } else {
    r = 329.7 * Math.pow(t - 60, -0.1332);
    g = 288.12 * Math.pow(t - 60, -0.0755);
    b = 255;
  }
  return [r, g, b].map((x) => Math.round(Math.max(0, Math.min(255, x))));
}

export const rgbCss = ([r, g, b]) => `rgb(${r}, ${g}, ${b})`;

export function lightColor(L) {
  return L.mode === "white" ? kelvinToRgb(L.kelvin) : hsvToRgb(L.hue, L.sat / 100, 1);
}
