// Pretend devices for Phase 1. Behaves roughly like the real ones, with delays,
// so the screens can be designed and tested without touching the real devices.
// Action names are the dashboard's own; Phase 2 maps them to Home Assistant.

const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const clone = (o) => JSON.parse(JSON.stringify(o));

export class MockBackend {
  constructor() {
    this.state = {
      light: { on: true, brightness: 75, mode: "color", hue: 277, sat: 86, kelvin: 3500, effect: null, theme: null },
      lava: { on: true, available: true },
      blacklight: { on: false, available: true, offline: 0 },
      sonos: {
        rooms: {
          living_room: { group: "living_room", source: "tv", volume: 30, muted: false, playing: true, night: false, speech: false },
          bedroom: { group: "bedroom", source: null, volume: 20, muted: false, playing: false },
          turntable: { group: "turntable", source: "line_in", volume: 50, muted: false, playing: false },
          roam: { group: "roam", source: null, volume: 54, muted: false, playing: false },
        },
      },
      appletv: { power: "off", app: null },
      tv: { power: "off" },
    };
    this.listeners = new Set();
    this.timers = [];
  }

  getState() {
    return clone(this.state);
  }

  onChange(fn) {
    this.listeners.add(fn);
  }

  emit() {
    const s = this.getState();
    this.listeners.forEach((fn) => fn(s));
  }

  later(ms, fn) {
    this.timers.push(setTimeout(() => { fn(); this.emit(); }, ms));
  }

  async call(action, d) {
    await wait(120 + Math.random() * 180); // network-ish delay
    const s = this.state;
    const rooms = s.sonos.rooms;
    switch (action) {
      // ---- light ----
      case "light.set": {
        const L = s.light;
        if ("hue" in d || "sat" in d || "kelvin" in d || "brightness" in d) L.on = true;
        Object.assign(L, d);
        if ("hue" in d || "sat" in d || "kelvin" in d) { L.effect = null; L.theme = null; }
        break;
      }
      case "light.effect":
        s.light.effect = d.name === "stop" ? null : d.name;
        if (d.name !== "stop") s.light.on = true;
        break;
      case "light.theme":
        // A single-zone bulb takes one random color from the theme (HA LIFX docs).
        Object.assign(s.light, { on: true, mode: "color", hue: Math.floor(Math.random() * 360), sat: 60 + Math.floor(Math.random() * 40), theme: d.name, effect: null });
        break;

      // ---- lava lamp plug ----
      case "lava.set":
        s.lava.on = !!d.on;
        break;

      // ---- blacklights (both plugs together) ----
      case "blacklight.set":
        s.blacklight.on = !!d.on;
        break;

      // ---- sonos ----
      case "sonos.join": {
        const coord = rooms[d.to].group;
        rooms[d.room].group = coord;
        rooms[d.room].playing = rooms[coord].playing;
        // members of the joining room's old group stay where they are
        break;
      }
      case "sonos.unjoin":
        rooms[d.room].group = d.room;
        break;
      case "sonos.source":
        rooms[d.room].source = d.source;
        rooms[d.room].playing = true;
        break;
      case "sonos.pause":
        rooms[d.room].playing = false;
        break;
      case "sonos.volume":
        rooms[d.room].volume = Math.max(0, Math.min(100, Math.round(d.volume)));
        break;
      case "sonos.mute":
        rooms[d.room].muted = !!d.muted;
        break;
      case "sonos.setting":
        rooms[d.room][d.key] = d.value;
        break;

      // ---- apple tv / tv ----
      case "appletv.power":
        if (d.on) {
          if (s.appletv.power !== "on") this.wakeAppleTV(false);
        } else {
          s.appletv.power = "off";
          s.appletv.app = null;
          this.later(3000, () => { this.state.tv.power = "off"; }); // Samsung follows over HDMI-CEC
        }
        break;
      case "appletv.key":
        if (s.appletv.power !== "on") this.wakeAppleTV(false); // any command wakes the Apple TV (pyatv FAQ)
        if (d.key === "home") s.appletv.app = null;
        break;
      case "appletv.launch":
        if (s.appletv.power !== "on") throw new Error("Apple TV is not ready yet");
        s.appletv.app = d.app;
        break;
      case "tv.power":
        s.tv.power = d.on ? "on" : "off";
        break;

      // ---- test helpers (dev panel only) ----
      case "dev.physicalRemoteWake":
        // Physical Siri Remote press: Apple TV wakes, Samsung follows, Sonos TV Autoplay
        // with "Ungroup on Autoplay" pulls Living Room to TV and leaves other rooms as they were.
        this.wakeAppleTV(true);
        break;
      case "dev.reset":
        this.timers.forEach(clearTimeout);
        Object.assign(this, new MockBackend(), { listeners: this.listeners });
        break;
      default:
        throw new Error("Unknown action " + action);
    }
    this.emit();
  }

  wakeAppleTV(takeover) {
    if (this.waking) return;
    this.waking = true;
    this.state.appletv.power = "waking";
    this.later(2500, () => {
      this.state.appletv.power = "on";
      this.waking = false;
    });
    this.later(3500, () => {
      this.state.tv.power = "on";
      if (takeover) {
        const lr = this.state.sonos.rooms.living_room;
        lr.group = "living_room";
        lr.source = "tv";
        lr.playing = true;
      }
    });
  }
}
