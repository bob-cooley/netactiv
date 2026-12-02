// Sonos rules for this house.
// - Record Player: Living Room joins the Turntable (Sonos Port) group and plays its line-in.
// - TV/Digital: Living Room leaves the Turntable group and plays TV.
// - Extra rooms (Bedroom; Roam 2 in the full view) can join either. If one was with the
//   active source when the user switches with these buttons, it follows. If TV takes over
//   some other way (physical remote), it is left where Sonos leaves it and the panel shows that.

import { CONFIG } from "../config.js";
import { call, getState } from "../store.js";

export const mode = (s) => (s.sonos.rooms.living_room.group === "turntable" ? "record" : "tv");
export const coordinatorFor = (m) => (m === "record" ? "turntable" : "living_room");
export const MODE_NAMES = { tv: "TV / Digital", record: "Record Player" };
export const EXTRA_ROOMS = CONFIG.sonos.extraRooms;

// Extra room status: { on: false } or { on: true, with: "tv"|"record", matchesActive: bool }
export function extraRoom(s, room) {
  const g = s.sonos.rooms[room]?.group;
  if (!g || g === room) return { on: false };
  const w = g === "turntable" ? "record" : "tv";
  return { on: true, with: w, matchesActive: w === mode(s) };
}

// Is anyone other than `except` still listening to the Turntable?
function turntableHasListeners(s, except) {
  return Object.entries(s.sonos.rooms).some(([r, v]) => r !== "turntable" && r !== except && v.group === "turntable");
}

export async function selectSource(next) {
  const s = getState();
  const current = mode(s);
  if (current === next) return;
  const followers = EXTRA_ROOMS.filter((r) => {
    const x = extraRoom(s, r);
    return x.on && x.matchesActive;
  });

  if (next === "record") {
    await call("sonos.source", { room: "turntable", source: "line_in" });
    await call("sonos.join", { room: "living_room", to: "turntable" });
    for (const r of followers) await call("sonos.join", { room: r, to: "turntable" });
  } else {
    await call("sonos.unjoin", { room: "living_room" });
    await call("sonos.source", { room: "living_room", source: "tv" });
    for (const r of followers) await call("sonos.join", { room: r, to: "living_room" });
    // Stop the Turntable if nobody is left on it (judged from the state before switching,
    // because Home Assistant's group updates can arrive a moment after the commands).
    const staying = Object.entries(s.sonos.rooms).some(([r, v]) =>
      v.group === "turntable" && r !== "turntable" && r !== "living_room" && !followers.includes(r));
    if (!staying) await call("sonos.pause", { room: "turntable" });
  }
}

export async function extraJoinActive(room) {
  await call("sonos.join", { room, to: coordinatorFor(mode(getState())) });
}

export async function extraOff(room) {
  const s = getState();
  const wasOnRecord = extraRoom(s, room).with === "record";
  await call("sonos.unjoin", { room });
  await call("sonos.pause", { room });
  if (wasOnRecord && mode(s) !== "record" && !turntableHasListeners(s, room)) {
    await call("sonos.pause", { room: "turntable" });
  }
}

export async function extraMoveToActive(room) {
  const s = getState();
  const leavingRecord = extraRoom(s, room).with === "record";
  await call("sonos.join", { room, to: coordinatorFor(mode(s)) });
  if (leavingRecord && !turntableHasListeners(s, room)) await call("sonos.pause", { room: "turntable" });
}

// Bedroom shortcuts (used by the main screen and earlier tests).
export const bedroom = (s) => extraRoom(s, "bedroom");
export const bedroomJoinActive = () => extraJoinActive("bedroom");
export const bedroomOff = () => extraOff("bedroom");
export const bedroomMoveToActive = () => extraMoveToActive("bedroom");
