// Builds the main screen and the full-screen views (opened by each panel's corner icon).

import { PANELS } from "./panels/index.js";
import { subscribe, call } from "./store.js";
import { el, icon, attempt } from "./ui.js";

const root = document.getElementById("app");
const updaters = new Set();

// ---- header with clock ----
const clock = el("div", { class: "clock" });
const dateEl = el("div", { class: "date" });
function tick() {
  const now = new Date();
  clock.textContent = now.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
  dateEl.textContent = now.toLocaleDateString([], { weekday: "long", month: "long", day: "numeric" });
}
tick();
setInterval(tick, 10000);

root.append(el("header", { class: "top" }, el("h1", {}, "Bob's house"), el("div", { class: "time" }, clock, dateEl)));

// ---- connection notice (real devices only; hidden when connected) ----
const connNote = el("div", { class: "conn-note", role: "status", hidden: true });
root.append(connNote);
const CONN_TEXT = {
  connecting: "Connecting to Home Assistant…",
  offline: "Can't reach Home Assistant. Retrying every few seconds. Is the Mac awake and Home Assistant running?",
  auth_failed: "Home Assistant rejected the access key in js/ha-secret.js.",
};
function showConn(s) {
  const text = s.conn === "error" ? s.connError : CONN_TEXT[s.conn];
  connNote.hidden = !text;
  connNote.textContent = text || "";
}

// ---- main grid ----
const grid = el("main", { class: "grid" });
for (const p of PANELS) {
  const body = el("div", { class: "panel-body" });
  const card = el("section", { class: `panel panel-${p.id}`, "aria-labelledby": `h-${p.id}` },
    el("div", { class: "panel-head" },
      el("h2", { id: `h-${p.id}` }, p.title),
      el("a", { class: "expand", href: `#/${p.id}`, "aria-label": `Open ${p.title} full screen` }, icon("expand"))),
    body);
  grid.append(card);
  updaters.add(p.small(body));
}
root.append(grid);

// ---- full-screen view ----
const overlay = el("div", { class: "overlay", hidden: true, role: "dialog", "aria-modal": "true", "aria-labelledby": "full-title" });
root.append(overlay);
let fullUpdater = null;
let closeTimer = null;
const FADE_MS = 250; // matches the fade in css/app.css

function route() {
  const id = location.hash.replace(/^#\/?/, "");
  const p = PANELS.find((x) => x.id === id);
  if (fullUpdater) { updaters.delete(fullUpdater); fullUpdater = null; }
  clearTimeout(closeTimer);
  if (!p) {
    // Fade the full view out (main-screen panels fade back in via CSS), then remove it.
    document.body.classList.remove("has-overlay");
    if (overlay.hidden) return;
    overlay.classList.add("closing");
    const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
    closeTimer = setTimeout(() => {
      overlay.hidden = true;
      overlay.classList.remove("closing");
      overlay.innerHTML = "";
    }, reduce ? 0 : FADE_MS);
    return;
  }
  overlay.classList.remove("closing");
  overlay.innerHTML = "";
  const body = el("div", { class: "full-body" });
  const back = el("button", { class: "back", onclick: closeFull }, icon("back"), el("span", {}, "Home"));
  overlay.append(el("div", { class: "full-head" }, back, el("h2", { id: "full-title" }, p.title)), body);
  overlay.hidden = false;
  document.body.classList.add("has-overlay");
  fullUpdater = p.full(body);
  updaters.add(fullUpdater);
  subscribeOnce();
  back.focus();
}

function closeFull() {
  if (history.length > 1 && location.hash) history.back();
  else location.hash = "";
}

document.addEventListener("keydown", (e) => {
  if (e.key === "Escape" && !overlay.hidden && !document.querySelector("dialog[open]")) closeFull();
});
window.addEventListener("hashchange", route);

// ---- state wiring ----
let latest = null;
function subscribeOnce() {
  if (latest) updaters.forEach((u) => u(latest));
}
subscribe((s) => {
  latest = s;
  showConn(s);
  updaters.forEach((u) => u(s));
});
route();

// ---- test controls for pretend devices (add ?dev=1 to the address) ----
if (new URLSearchParams(location.search).has("dev")) {
  root.append(el("aside", { class: "dev", "aria-label": "Test controls" },
    el("strong", {}, "Test controls"),
    el("button", { class: "btn", onclick: () => attempt(() => call("dev.physicalRemoteWake"), "Test") }, "Press physical Apple TV remote"),
    el("button", { class: "btn", onclick: () => attempt(() => call("dev.reset"), "Test") }, "Reset pretend devices")));
}
