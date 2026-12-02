// Apple TV panel. Small: copy of the physical remote, app buttons, Off. Full: the existing remote with live picture.

import { CONFIG } from "../config.js";
import { call } from "../store.js";
import { el, icon, attempt, holdRepeat } from "../ui.js";
import { launchApp, allOff, allOn, sendKey, dismissSequence, isBusy } from "../logic/appletv.js";
import { mode, MODE_NAMES } from "../logic/sonos.js";

export const appletv = {
  id: "appletv",
  title: "Apple TV",

  small(body) {
    const remote = remoteControl();
    const status = el("div", { class: "atv-status", "aria-live": "polite" });
    const apps = el("div", { class: "app-grid" },
      CONFIG.apps.map((a) => el("button", { class: "app-btn", "data-app": a.id, onclick: () => launchApp(a) }, a.name)));
    // One button that toggles: "Turn off TV" while the Apple TV is on, "Turn on TV" while it's asleep.
    let isOn = false;
    const offLabel = el("span", {}, "Turn off TV");
    const off = el("button", { class: "off-btn", onclick: () => (isOn ? allOff() : allOn()) }, icon("power"), offLabel);
    const seq = el("div", { class: "sequence", hidden: true });

    body.append(el("div", { class: "atv-small" },
      remote.node,
      el("div", { class: "atv-side" }, status, apps, off, seq)));

    return (s) => {
      const p = s.appletv.power;
      status.innerHTML = "";
      status.append(
        el("span", { class: `dot ${p === "on" ? "on" : p === "waking" ? "waking" : ""}` }),
        el("span", {}, p === "on" ? (s.appletv.app ? `On · ${s.appletv.app}` : "On · Home screen") : p === "waking" ? "Waking up" : "Off"),
        el("span", { class: "muted" }, ` · Sound: ${MODE_NAMES[mode(s)]}`));
      document.querySelectorAll(".app-btn").forEach((b) => {
        const app = CONFIG.apps.find((a) => a.id === b.dataset.app);
        b.setAttribute("aria-current", String(p === "on" && s.appletv.app === app.name));
      });
      renderSequence(seq, s.local.sequence);
      const busy = isBusy();
      apps.querySelectorAll("button").forEach((b) => (b.disabled = busy));
      isOn = p !== "off";
      offLabel.textContent = isOn ? "Turn off TV" : "Turn on TV";
      off.classList.toggle("is-off", !isOn);
      off.disabled = busy;
      remote.setVolumeLabel(s.sonos.rooms.living_room);
    };
  },

  full(body) {
    // The time stamp makes the browser fetch the remote page fresh each time this view opens,
    // instead of reusing a saved copy.
    const src = CONFIG.remoteUrl + (CONFIG.remoteUrl.includes("?") ? "&" : "?") + "t=" + Date.now();
    const frame = el("iframe", { class: "remote-frame", title: "Apple TV remote with live picture" });
    // Load the remote page after the view has faded in, so loading it doesn't stutter the fade;
    // it then fades in on its own (.remote-frame.loaded in css/app.css).
    frame.addEventListener("load", () => { if (frame.src) frame.classList.add("loaded"); });
    setTimeout(() => { if (frame.isConnected) frame.src = src; }, 260);
    body.append(el("div", { class: "atv-full" }, frame));
    return () => {};
  },
};

function renderSequence(node, q) {
  if (!q) { node.hidden = true; return; }
  node.hidden = false;
  node.innerHTML = "";
  node.append(el("h3", {}, q.title),
    el("ol", {}, q.steps.map((st) => el("li", { class: `step ${st.status}` },
      el("span", { class: "step-mark", "aria-hidden": "true" }, st.status === "done" ? icon("check") : st.status === "failed" ? icon("close") : ""),
      el("span", {}, st.label),
      el("span", { class: "sr-only" }, ` (${st.status})`)))));
  if (q.failed) {
    node.append(el("p", { class: "seq-error" }, q.error),
      el("button", { class: "btn", onclick: dismissSequence }, "Dismiss"));
  }
}

// Layout follows the physical Siri Remote: clickpad, Back and TV, Play/Pause and Mute, volume, power.
// (The Siri button is left out: it can't be pressed remotely.)
function remoteControl() {
  const key = (k, label, ic, cls = "") => {
    const b = el("button", { class: `rk ${cls}`, "aria-label": label }, icon(ic));
    holdRepeat(b, () => attempt(() => sendKey(k), label), { delay: 500, every: 180 });
    return b;
  };
  const pad = el("div", { class: "clickpad" },
    key("up", "Up", "up", "pad-up"),
    key("left", "Left", "left", "pad-left"),
    (() => {
      const b = el("button", { class: "rk pad-select", "aria-label": "Select" });
      b.addEventListener("click", () => attempt(() => sendKey("select"), "Select"));
      return b;
    })(),
    key("right", "Right", "right", "pad-right"),
    key("down", "Down", "down", "pad-down"));

  const btn = (k, label, ic) => {
    const b = el("button", { class: "rk round", "aria-label": label }, icon(ic));
    b.addEventListener("click", () => attempt(() => sendKey(k), label));
    return b;
  };

  const step = CONFIG.sonos.volumeStep;
  let lr = { volume: 0, muted: false };
  const volUp = el("button", { class: "rk vol-up", "aria-label": "Volume up (Living Room)" }, icon("plus"));
  const volDown = el("button", { class: "rk vol-down", "aria-label": "Volume down (Living Room)" }, icon("minus"));
  holdRepeat(volUp, () => attempt(() => call("sonos.volume", { room: "living_room", volume: lr.volume + step }), "Volume"));
  holdRepeat(volDown, () => attempt(() => call("sonos.volume", { room: "living_room", volume: lr.volume - step }), "Volume"));
  const muteBtn = el("button", { class: "rk round", "aria-label": "Mute (Living Room)" }, icon("mute"));
  muteBtn.addEventListener("click", () => attempt(() => call("sonos.mute", { room: "living_room", muted: !lr.muted }), "Mute"));
  const volLabel = el("div", { class: "vol-label" });

  const power = el("button", { class: "rk round power", "aria-label": "Apple TV power on" }, icon("power"));
  power.addEventListener("click", () => attempt(() => call("appletv.power", { on: true }), "Power"));

  const node = el("div", { class: "siri-remote", role: "group", "aria-label": "Apple TV remote" },
    el("div", { class: "remote-top" }, power),
    pad,
    el("div", { class: "remote-grid" },
      btn("menu", "Back", "menu"),
      btn("home", "TV / Home", "home"),
      btn("play_pause", "Play or pause", "playPause"),
      muteBtn),
    el("div", { class: "rocker" }, volUp, volLabel, volDown));

  return {
    node,
    setVolumeLabel(r) {
      lr = r;
      volLabel.textContent = r.muted ? "Muted" : String(r.volume);
      muteBtn.setAttribute("aria-pressed", String(r.muted));
    },
  };
}
