// Apple TV one-tap sequences: open an app from any state, and turn everything off.

import { CONFIG } from "../config.js";
import { call, getState, setLocal, waitFor } from "../store.js";
import { confirmDialog } from "../ui.js";
import { mode, selectSource } from "./sonos.js";

const wait = (ms) => new Promise((r) => setTimeout(r, ms));

async function runSteps(title, steps) {
  const view = { title, steps: steps.map((s) => ({ label: s.label, status: "waiting" })), done: false, failed: false };
  setLocal("sequence", view);
  for (let i = 0; i < steps.length; i++) {
    view.steps[i].status = "running";
    setLocal("sequence", view);
    try {
      await steps[i].run();
      view.steps[i].status = "done";
    } catch (e) {
      view.steps[i].status = "failed";
      view.failed = true;
      view.error = e.message || String(e);
      setLocal("sequence", view);
      return false;
    }
    setLocal("sequence", view);
  }
  view.done = true;
  setLocal("sequence", view);
  setTimeout(() => { if (getState().local.sequence === view) setLocal("sequence", null); }, 1500);
  return true;
}

export function dismissSequence() {
  setLocal("sequence", null);
}

export const isBusy = () => {
  const q = getState().local.sequence;
  return !!q && !q.done && !q.failed;
};

export async function launchApp(app) {
  if (isBusy()) return;
  const s = getState();
  const steps = [];

  if (mode(s) === "record") {
    const ok = await confirmDialog({
      title: "Record Player is on",
      message: `Switch the Living Room to TV and open ${app.name}?`,
      ok: "Switch to TV",
      cancel: "Keep record playing",
    });
    if (!ok) return;
    steps.push({ label: "Switch sound to TV", run: () => selectSource("tv") });
  }

  steps.push({
    label: "Wake Apple TV",
    run: async () => {
      if (getState().appletv.power === "on") return;
      await call("appletv.power", { on: true });
      await waitFor((st) => st.appletv.power === "on", CONFIG.wakeTimeoutMs).catch(() => {
        throw new Error("Apple TV did not wake up");
      });
    },
  });

  steps.push({
    label: `Open ${app.name}`,
    run: async () => {
      let lastErr;
      for (let i = 0; i < CONFIG.launchRetries; i++) {
        try {
          return await call("appletv.launch", { app: app.name });
        } catch (e) {
          lastErr = e;
          await wait(CONFIG.launchRetryDelayMs);
        }
      }
      throw lastErr;
    },
  });

  return runSteps(`Opening ${app.name}`, steps);
}

export async function allOff() {
  if (isBusy()) return;
  // Stop and Home only when the Apple TV is awake: any command wakes it (pyatv FAQ).
  const awake = getState().appletv.power === "on";
  const steps = [];
  if (awake) {
    steps.push(
      { label: "Stop what's playing", run: () => call("appletv.key", { key: "stop" }) },
      { label: "Go to the Home screen", run: async () => { await call("appletv.key", { key: "home" }); await wait(1000); } },
    );
  }
  // The Samsung is NOT sent its own off command: it turns off by following the Apple TV over
  // HDMI-CEC. Turning it off from the TV side stops the Apple TV remote from waking it
  // (user tests 2026-11-30/12-01).
  steps.push({ label: "Turn off Apple TV (TV follows)", run: () => call("appletv.power", { on: false }) });
  return runSteps("Turning off", steps);
}

// Wake the Apple TV; the Samsung follows over HDMI-CEC. Sends the same command as the
// "TV on" button in the full remote (pyatv power.turn_on, via Home Assistant's media_player.turn_on).
export async function allOn() {
  if (isBusy()) return;
  return runSteps("Turning on", [{
    label: "Wake Apple TV (TV follows)",
    run: async () => {
      await call("appletv.power", { on: true });
      await waitFor((st) => st.appletv.power === "on", CONFIG.wakeTimeoutMs).catch(() => {
        throw new Error("Apple TV did not wake up");
      });
    },
  }]);
}

export function sendKey(key) {
  return call("appletv.key", { key });
}
