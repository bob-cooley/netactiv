// The one place panels read device state from and send commands to.
// The backend (pretend devices now, Home Assistant later) sits behind this.

import { CONFIG } from "./config.js";
import { MockBackend } from "./mock.js";

const listeners = new Set();
let deviceState = null;
const local = { sequence: null }; // dashboard-only state (e.g. the app-launch progress)

const choice = "mock"; // demo: pretend devices only

async function makeBackend() {
  if (choice === "mock") return new MockBackend();
  throw new Error("Unknown backend: " + choice);
}

// If the real backend can't start (e.g. no access key), show pretend-device layout
// but block every command and report why in the header.
let backend;
try {
  backend = await makeBackend();
} catch (e) {
  backend = new MockBackend();
  const msg = e.message || String(e);
  const base = backend.getState.bind(backend);
  backend.getState = () => ({ ...base(), conn: "error", connError: msg });
  backend.call = async () => { throw new Error(msg); };
}

backend.onChange((s) => {
  deviceState = s;
  notify();
});
deviceState = backend.getState();

function notify() {
  const s = getState();
  listeners.forEach((fn) => fn(s));
}

export function getState() {
  return { ...deviceState, local };
}

export function subscribe(fn) {
  listeners.add(fn);
  fn(getState());
  return () => listeners.delete(fn);
}

export function call(action, data = {}) {
  return backend.call(action, data);
}

export function setLocal(key, value) {
  local[key] = value;
  notify();
}

// Waits until test(state) is true, or rejects after timeoutMs.
export function waitFor(test, timeoutMs) {
  return new Promise((resolve, reject) => {
    if (test(getState())) return resolve();
    const timer = setTimeout(() => {
      unsub();
      reject(new Error("Timed out"));
    }, timeoutMs);
    const unsub = subscribe((s) => {
      if (test(s)) {
        clearTimeout(timer);
        setTimeout(() => unsub(), 0);
        resolve();
      }
    });
  });
}

export { backend };
