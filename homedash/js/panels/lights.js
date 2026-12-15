// Lights panel. Small: on/off. Full: color wheel, whites, effects, themes.

import { CONFIG } from "../config.js";
import { call } from "../store.js";
import { el, icon, attempt, throttle, hsvToRgb, kelvinToRgb, rgbCss, lightColor } from "../ui.js";
import { lavaLamp } from "../lava.js";

const setLight = throttle((d) => attempt(() => call("light.set", d), "Light"), 200);

export const lights = {
  id: "lights",
  title: "Lights",

  small(body) {
    // Living Room Lamp: original size and layout, at the top of the panel.
    const btn = el("button", { class: "light-toggle", "aria-pressed": "false",
      onclick: () => attempt(() => call("light.set", { on: !current.on }), "Light") }, icon("bulb"));
    const label = el("div", { class: "light-label" });
    const name = el("div", { class: "light-name" }, CONFIG.light.name);
    const lampRow = el("div", { class: "lamp-row" }, btn, el("div", { class: "lamp-text" }, name, label));
    // Lava lamp below, the same width as the lamp circle.

    // Lava lamp: the lamp artwork is the button; animated lava while the plug is on.
    const lava = lavaLamp();
    const lavaLabel = el("div", { class: "light-label" });
    const lavaBtn = el("button", { class: "lava-btn", "aria-pressed": "false",
      onclick: () => attempt(() => call("lava.set", { on: !lavaState.on }), "Lava lamp") },
      lava.node, el("div", { class: "lamp-text" }, el("div", { class: "light-name" }, CONFIG.lava.name), lavaLabel));

    // Blacklights: both plugs as one button, styled like the Living Room Lamp.
    const blBtn = el("button", { class: "light-toggle blacklight-toggle", "aria-pressed": "false",
      onclick: () => attempt(() => call("blacklight.set", { on: !blState.on }), "Blacklights") }, icon("blacklight"));
    const blLabel = el("div", { class: "light-label" });
    const blRow = el("div", { class: "lamp-row blacklight-row" }, blBtn,
      el("div", { class: "lamp-text" }, el("div", { class: "light-name" }, CONFIG.blacklight.name), blLabel));

    body.append(el("div", { class: "light-small" }, lampRow, lavaBtn, blRow));
    let current = {}, lavaState = {}, blState = {};
    return (s) => {
      current = s.light;
      const rgb = rgbCss(lightColor(current));
      btn.setAttribute("aria-pressed", String(current.on));
      btn.setAttribute("aria-label", `${CONFIG.light.name}: ${current.on ? "on" : "off"}. Tap to turn ${current.on ? "off" : "on"}`);
      btn.style.setProperty("--glow", current.on ? rgb : "transparent");
      label.textContent = current.on ? `On · ${current.brightness}%` : "Off";

      lavaState = s.lava || { on: false, available: false };
      const ready = lavaState.available;
      lava.setOn(lavaState.on);
      lavaBtn.disabled = !ready;
      lavaBtn.setAttribute("aria-pressed", String(lavaState.on));
      lavaBtn.setAttribute("aria-label", ready
        ? `${CONFIG.lava.name}: ${lavaState.on ? "on" : "off"}. Tap to turn ${lavaState.on ? "off" : "on"}`
        : `${CONFIG.lava.name}: ${lavaState.setUp === false ? "not set up yet" : "unavailable"}`);
      lavaLabel.textContent = !ready ? (lavaState.setUp === false ? "Not set up yet" : "Unavailable") : lavaState.on ? "On" : "Off";

      blState = s.blacklight || { on: false, available: false };
      const blReady = blState.available;
      const blText = !blReady ? (blState.setUp === false ? "Not set up yet" : "Unavailable")
        : (blState.on ? "On" : "Off") + (blState.offline ? " · 1 plug offline" : "");
      blBtn.disabled = !blReady;
      blBtn.setAttribute("aria-pressed", String(!!blState.on));
      blBtn.setAttribute("aria-label", blReady
        ? `${CONFIG.blacklight.name}: ${blText}. Tap to turn ${blState.on ? "off" : "on"}`
        : `${CONFIG.blacklight.name}: ${blText}`);
      blLabel.textContent = blText;
    };
  },

  full(body) {
    const tabs = ["Color", "Whites", "Effects", "Themes"];
    let tab = "Color";
    const tabBar = el("div", { class: "tabs", role: "tablist" });
    const pane = el("div", { class: "light-pane" });
    const tabButtons = tabs.map((t) => el("button", { class: "tab", role: "tab", onclick: () => select(t) }, t));
    tabBar.append(...tabButtons);

    const wheel = colorWheel();
    const whites = whitesControl();
    const effects = effectsControl();
    const themes = themesControl();
    const views = { Color: wheel.node, Whites: whites.node, Effects: effects.node, Themes: themes.node };
    const bright = brightnessSlider();

    pane.append(el("div", { class: "light-main" }, ...Object.values(views)), bright.node);
    body.append(el("div", { class: "light-full" }, pane, tabBar));

    function select(t) {
      tab = t;
      tabButtons.forEach((b) => b.setAttribute("aria-selected", String(b.textContent === t)));
      Object.entries(views).forEach(([k, v]) => (v.hidden = k !== t));
      if (t === "Color") wheel.redraw();
    }
    select(tab);

    return (s) => {
      wheel.update(s.light);
      whites.update(s.light);
      effects.update(s.light);
      themes.update(s.light);
      bright.update(s.light);
    };
  },
};

// ---- color wheel (red at top, clockwise, white center; like the LIFX app) ----
function colorWheel() {
  // The wheel colors are drawn by CSS gradients (see .wheel-canvas in css/app.css), not pixel by
  // pixel: same colors, no work for the processor, so opening Lights doesn't stall the fade.
  const canvas = el("div", { class: "wheel-canvas", "aria-hidden": "true" });
  const handle = el("div", { class: "wheel-handle" });
  const readout = el("div", { class: "readout" });
  const wrap = el("div", { class: "wheel", role: "slider", tabindex: "0",
    "aria-label": "Color. Arrow keys change hue, up and down change saturation" }, canvas, handle);
  const node = el("div", { class: "wheel-view" }, readout, wrap);
  let hue = 0, sat = 0, dragging = false, size = 0;

  function redraw() {
    const rect = wrap.getBoundingClientRect();
    if (!rect.width) return;
    size = rect.width;
    place();
  }

  function place() {
    const R = size / 2;
    const a = hue * Math.PI / 180, rr = (sat / 100) * R;
    handle.style.left = `${R + Math.sin(a) * rr}px`;
    handle.style.top = `${R - Math.cos(a) * rr}px`;
    handle.style.background = rgbCss(hsvToRgb(hue, sat / 100, 1));
    readout.innerHTML = `Hue: ${Math.round(hue)}° &nbsp; Sat: ${Math.round(sat)}<small>%</small>`;
    wrap.setAttribute("aria-valuetext", `Hue ${Math.round(hue)} degrees, saturation ${Math.round(sat)} percent`);
  }

  function fromPointer(e) {
    const rect = wrap.getBoundingClientRect();
    const dx = e.clientX - rect.left - rect.width / 2;
    const dy = e.clientY - rect.top - rect.height / 2;
    hue = (Math.atan2(dx, -dy) * 180 / Math.PI + 360) % 360;
    sat = Math.min(1, Math.sqrt(dx * dx + dy * dy) / (rect.width / 2)) * 100;
    place();
    setLight({ mode: "color", hue: Math.round(hue), sat: Math.round(sat) });
  }

  wrap.addEventListener("pointerdown", (e) => { dragging = true; wrap.setPointerCapture(e.pointerId); fromPointer(e); });
  wrap.addEventListener("pointermove", (e) => dragging && fromPointer(e));
  ["pointerup", "pointercancel"].forEach((ev) => wrap.addEventListener(ev, () => (dragging = false)));
  wrap.addEventListener("keydown", (e) => {
    const k = { ArrowLeft: [-5, 0], ArrowRight: [5, 0], ArrowUp: [0, 5], ArrowDown: [0, -5] }[e.key];
    if (!k) return;
    e.preventDefault();
    hue = (hue + k[0] + 360) % 360;
    sat = Math.max(0, Math.min(100, sat + k[1]));
    place();
    setLight({ mode: "color", hue: Math.round(hue), sat: Math.round(sat) });
  });
  new ResizeObserver(() => redraw()).observe(wrap);

  return {
    node,
    redraw,
    update(L) {
      if (dragging) return;
      hue = L.hue; sat = L.sat;
      if (size) place();
    },
  };
}

// ---- vertical brightness slider with power button ----
function brightnessSlider() {
  const fill = el("div", { class: "bright-fill" });
  const track = el("div", { class: "bright-track", role: "slider", tabindex: "0", "aria-label": "Brightness",
    "aria-valuemin": "1", "aria-valuemax": "100" }, fill);
  const power = el("button", { class: "bright-power", "aria-label": "Turn light on or off",
    onclick: () => attempt(() => call("light.set", { on: !on }), "Light") }, icon("power"));
  const value = el("div", { class: "readout bright-value" });
  const node = el("div", { class: "bright" }, value, el("div", { class: "bright-col" }, track, power));
  let v = 50, on = true, dragging = false;

  function show() {
    fill.style.height = `${v}%`;
    value.innerHTML = `${icon("bulb").outerHTML} ${on ? Math.round(v) : 0}<small>%</small>`;
    track.setAttribute("aria-valuenow", String(Math.round(v)));
    power.setAttribute("aria-pressed", String(on));
    node.classList.toggle("is-off", !on);
  }
  function fromPointer(e) {
    const r = track.getBoundingClientRect();
    v = Math.max(1, Math.min(100, (1 - (e.clientY - r.top) / r.height) * 100));
    on = true;
    show();
    setLight({ brightness: Math.round(v) });
  }
  track.addEventListener("pointerdown", (e) => { dragging = true; track.setPointerCapture(e.pointerId); fromPointer(e); });
  track.addEventListener("pointermove", (e) => dragging && fromPointer(e));
  ["pointerup", "pointercancel"].forEach((ev) => track.addEventListener(ev, () => (dragging = false)));
  track.addEventListener("keydown", (e) => {
    const k = { ArrowUp: 5, ArrowRight: 5, ArrowDown: -5, ArrowLeft: -5 }[e.key];
    if (!k) return;
    e.preventDefault();
    v = Math.max(1, Math.min(100, v + k));
    show();
    setLight({ brightness: Math.round(v) });
  });

  return {
    node,
    update(L) {
      on = L.on;
      if (!dragging) v = L.brightness;
      show();
    },
  };
}

// ---- whites ----
function whitesControl() {
  const { kelvinMin: min, kelvinMax: max } = CONFIG.light;
  const stops = [];
  for (let k = min; k <= max; k += 500) stops.push(rgbCss(kelvinToRgb(k)));
  const thumb = el("div", { class: "k-thumb" });
  const track = el("div", { class: "k-track", role: "slider", tabindex: "0", "aria-label": "White temperature",
    "aria-valuemin": String(min), "aria-valuemax": String(max), style: `background: linear-gradient(90deg, ${stops.join(",")})` }, thumb);
  const readout = el("div", { class: "readout" });
  const presets = el("div", { class: "chip-row" },
    [2700, 3500, 4000, 5000, 6500].map((k) =>
      el("button", { class: "chip", onclick: () => set(k) },
        el("span", { class: "swatch", style: `background:${rgbCss(kelvinToRgb(k))}` }), `${k} K`)));
  const node = el("div", { class: "whites" }, readout, track, el("p", { class: "hint" }, "Warm to cool. Range from the LIFX spec; to be checked on the real bulb."), presets);
  let k = 3500, dragging = false;

  function show() {
    thumb.style.left = `${((k - min) / (max - min)) * 100}%`;
    thumb.style.background = rgbCss(kelvinToRgb(k));
    readout.innerHTML = `White: ${Math.round(k)} K`;
    track.setAttribute("aria-valuenow", String(Math.round(k)));
  }
  function set(val) {
    k = Math.round(Math.max(min, Math.min(max, val)) / 50) * 50;
    show();
    setLight({ mode: "white", kelvin: k });
  }
  function fromPointer(e) {
    const r = track.getBoundingClientRect();
    set(min + ((e.clientX - r.left) / r.width) * (max - min));
  }
  track.addEventListener("pointerdown", (e) => { dragging = true; track.setPointerCapture(e.pointerId); fromPointer(e); });
  track.addEventListener("pointermove", (e) => dragging && fromPointer(e));
  ["pointerup", "pointercancel"].forEach((ev) => track.addEventListener(ev, () => (dragging = false)));
  track.addEventListener("keydown", (e) => {
    const d = { ArrowRight: 100, ArrowUp: 100, ArrowLeft: -100, ArrowDown: -100 }[e.key];
    if (d) { e.preventDefault(); set(k + d); }
  });

  return { node, update(L) { if (!dragging) { k = L.kelvin; show(); } } };
}

// ---- effects (those the Home Assistant LIFX docs list for a single-zone color bulb) ----
function effectsControl() {
  const items = [
    { name: "pulse", label: "Pulse", desc: "Flashes a color and back" },
    { name: "colorloop", label: "Color loop", desc: "Cycles around the color wheel" },
  ];
  const buttons = items.map((it) =>
    el("button", { class: "effect", "aria-pressed": "false", onclick: () => attempt(() => call("light.effect", { name: it.name }), "Effect") },
      el("strong", {}, it.label), el("span", {}, it.desc)));
  const stop = el("button", { class: "btn", onclick: () => attempt(() => call("light.effect", { name: "stop" }), "Effect") }, "Stop effect");
  const node = el("div", { class: "effects" }, el("div", { class: "effect-grid" }, buttons), stop);
  return {
    node,
    update(L) {
      buttons.forEach((b, i) => b.setAttribute("aria-pressed", String(L.effect === items[i].name)));
      stop.disabled = !L.effect;
    },
  };
}

// ---- themes ----
function themesControl() {
  const buttons = CONFIG.themes.map((t) =>
    el("button", { class: "chip theme", "aria-pressed": "false", onclick: () => attempt(() => call("light.theme", { name: t }), "Theme") }, t));
  const node = el("div", { class: "themes" },
    el("p", { class: "hint" }, "A single bulb takes one color picked at random from the theme. Full list of themes arrives with the real devices."),
    el("div", { class: "chip-row wrap" }, buttons));
  return { node, update(L) { buttons.forEach((b) => b.setAttribute("aria-pressed", String(L.theme === b.textContent))); } };
}
