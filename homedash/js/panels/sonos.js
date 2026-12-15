// Sonos panel. Small: source buttons, Bedroom and Roam 2, volumes (rooms that are off are greyed out).
// Full: the same plus Playbar settings.

import { CONFIG } from "../config.js";
import { call } from "../store.js";
import { el, icon, attempt, throttle, holdRepeat } from "../ui.js";
import { mode, extraRoom, selectSource, extraJoinActive, extraOff, extraMoveToActive, MODE_NAMES, EXTRA_ROOMS } from "../logic/sonos.js";

const ROOMS = CONFIG.sonos.rooms;

export const sonos = {
  id: "sonos",
  title: "Audio / Sonos",

  small(body) {
    const src = sourceControls(EXTRA_ROOMS);
    const vols = ["living_room", ...EXTRA_ROOMS].map((r) => volumeControl(r, r !== "living_room"));
    body.append(el("div", { class: "sonos-small" }, src.node, vols.map((v) => v.node)));
    return (s) => { src.update(s); vols.forEach((v) => v.update(s)); };
  },

  full(body) {
    const src = sourceControls(EXTRA_ROOMS);
    const vols = ["living_room", ...EXTRA_ROOMS].map((r) => volumeControl(r, true));
    const settings = playbarSettings();
    body.append(el("div", { class: "sonos-full" },
      el("section", { class: "card" }, el("h2", {}, "Source"), src.node),
      el("section", { class: "card" }, el("h2", {}, "Volume"), vols.map((v) => v.node)),
      el("section", { class: "card" }, el("h2", {}, "Living Room sound"), settings.node)));
    return (s) => { src.update(s); vols.forEach((v) => v.update(s)); settings.update(s); };
  },
};

// Busy guard so a second tap doesn't start while Sonos is still regrouping.
let busy = false;
async function run(fn, what) {
  if (busy) return;
  busy = true;
  document.querySelectorAll(".sonos-src, .bed-btn").forEach((b) => b.classList.add("is-busy"));
  await attempt(fn, what);
  busy = false;
  document.querySelectorAll(".sonos-src, .bed-btn").forEach((b) => b.classList.remove("is-busy"));
}

function sourceControls(extraRooms) {
  const tv = el("button", { class: "sonos-src", "aria-pressed": "false", onclick: () => run(() => selectSource("tv"), "Switch source") },
    icon("tv"), el("span", {}, MODE_NAMES.tv));
  const rec = el("button", { class: "sonos-src", "aria-pressed": "false", onclick: () => run(() => selectSource("record"), "Switch source") },
    icon("record"), el("span", {}, MODE_NAMES.record));
  const rows = extraRooms.map(extraRoomRow);

  const node = el("div", { class: "sonos-sources" },
    el("div", { class: "src-row" }, tv, rec),
    el("div", { class: "extra-rooms" }, rows.map((r) => r.node)));

  return {
    node,
    update(s) {
      const m = mode(s);
      tv.setAttribute("aria-pressed", String(m === "tv"));
      rec.setAttribute("aria-pressed", String(m === "record"));
      rows.forEach((r) => r.update(s));
    },
  };
}

// One room that can join either source. The button toggles in place; its color shows the state:
// off = plain, on the active source = lime, left on the other source (e.g. TV took over) = amber.
// Tapping an amber button moves the room to the active source; tapping a lime one turns it off.
function extraRoomRow(room) {
  const name = ROOMS[room];
  let current = { on: false };
  const btn = el("button", { class: "bed-btn room-toggle", "aria-pressed": "false",
    onclick: () => run(() => {
      if (!current.on) return extraJoinActive(room);
      if (!current.matchesActive) return extraMoveToActive(room);
      return extraOff(room);
    }, name) },
    icon(room === "bedroom" ? "bed" : "speaker"), el("span", { class: "bed-text" }, name));
  // Short text under the button so the state isn't shown by color alone.
  const status = el("p", { class: "bed-status", "aria-live": "polite" });
  const node = el("div", { class: "extra-room" }, btn, status);

  return {
    node,
    update(s) {
      const m = mode(s);
      const b = (current = extraRoom(s, room));
      const behind = b.on && !b.matchesActive;
      btn.setAttribute("aria-pressed", String(b.on));
      btn.classList.toggle("behind", behind);
      btn.setAttribute("aria-label", !b.on ? `${name} is off. Tap to add to ${MODE_NAMES[m]}`
        : behind ? `${name} is still on ${MODE_NAMES[b.with]}. Tap to move to ${MODE_NAMES[m]}`
        : `${name} is on. Tap to turn off`);
      status.textContent = !b.on ? "Off" : behind ? `On ${MODE_NAMES[b.with]} · tap to move` : "On";
      status.classList.toggle("warn", behind);
    },
  };
}

function volumeControl(room, showName = false) {
  const step = CONFIG.sonos.volumeStep;
  let vol = 0, muted = false, dragging = false;
  const send = throttle((v) => attempt(() => call("sonos.volume", { room, volume: v }), "Volume"), 200);
  const range = el("input", { type: "range", min: "0", max: "100", step: "1", class: "vol-range", "aria-label": `${ROOMS[room]} volume` });
  const value = el("span", { class: "vol-value" });
  const minus = el("button", { class: "icon-btn", "aria-label": `${ROOMS[room]} volume down` }, icon("minus"));
  const plus = el("button", { class: "icon-btn", "aria-label": `${ROOMS[room]} volume up` }, icon("plus"));
  const muteBtn = el("button", { class: "icon-btn", "aria-pressed": "false",
    onclick: () => attempt(() => call("sonos.mute", { room, muted: !muted }), "Mute") });
  const bump = (d) => { vol = Math.max(0, Math.min(100, vol + d)); paint(); send(vol); };
  holdRepeat(minus, () => bump(-step));
  holdRepeat(plus, () => bump(step));
  range.addEventListener("input", () => { dragging = true; vol = +range.value; paint(); send(vol); });
  range.addEventListener("change", () => (dragging = false));

  function paint() {
    range.value = String(vol);
    range.style.setProperty("--pct", `${vol}%`);
    value.textContent = muted ? "Muted" : String(vol);
    muteBtn.innerHTML = "";
    muteBtn.append(icon(muted ? "mute" : "speaker"));
    muteBtn.setAttribute("aria-pressed", String(muted));
    muteBtn.setAttribute("aria-label", muted ? `Unmute ${ROOMS[room]}` : `Mute ${ROOMS[room]}`);
  }

  const node = el("div", { class: "vol" },
    el("div", { class: "vol-head" }, el("span", {}, `${ROOMS[room]}${showName ? "" : " volume"}`), value),
    el("div", { class: "vol-row" }, muteBtn, minus, range, plus));

  return {
    node,
    update(s) {
      const r = s.sonos.rooms[room];
      muted = r.muted;
      if (!dragging) vol = r.volume;
      paint();
      // Extra rooms (Bedroom, Roam 2) are greyed out while they aren't playing either source.
      // The controls still work, so a volume can be set before the room is turned on.
      if (EXTRA_ROOMS.includes(room)) {
        const off = !extraRoom(s, room).on;
        node.classList.toggle("vol-off", off);
        range.setAttribute("aria-label", `${ROOMS[room]} volume${off ? " (room is off)" : ""}`);
      }
    },
  };
}

function playbarSettings() {
  // Setting names from the Home Assistant Sonos docs (home theater devices).
  const items = [
    { key: "night", label: "Night Sound", desc: "Quieter loud parts" },
    { key: "speech", label: "Speech Enhancement", desc: "Clearer dialogue" },
  ];
  const toggles = items.map((it) => {
    const b = el("button", { class: "switch", role: "switch", "aria-checked": "false" }, el("span", { class: "switch-knob" }));
    b.addEventListener("click", () => attempt(() => call("sonos.setting", { room: "living_room", key: it.key, value: b.getAttribute("aria-checked") !== "true" }), it.label));
    return { it, b };
  });
  const node = el("div", { class: "settings" }, toggles.map(({ it, b }) =>
    el("label", { class: "setting" }, el("span", {}, el("strong", {}, it.label), el("small", {}, it.desc)), b)));
  return {
    node,
    update(s) {
      toggles.forEach(({ it, b }) => b.setAttribute("aria-checked", String(!!s.sonos.rooms.living_room[it.key])));
    },
  };
}
