// Demo only. Loaded before the Apple TV remote page's own script in the online demo.
// Answers the page's server requests with pretend data, so every control works
// without a server, an Apple TV or a network connection. Nothing is sent anywhere.
(() => {
  const sonos = { volume: 30, muted: false };
  const APPS = [
    { id: "youtube", name: "YouTube" }, { id: "netflix", name: "Netflix" },
    { id: "hulu", name: "Hulu" }, { id: "disney", name: "Disney+" },
    { id: "plex", name: "Plex" }, { id: "tv", name: "TV" },
    { id: "music", name: "Music" }, { id: "photos", name: "Photos" },
  ];
  let favorites = ["youtube", "netflix", "hulu", "disney", "plex"];
  let app = "Plex", autostart = false;

  const reply = (path, body) => {
    switch (path) {
      case "/api/key":
        if (body.key === "volume_up") sonos.volume = Math.min(100, sonos.volume + 2);
        if (body.key === "volume_down") sonos.volume = Math.max(0, sonos.volume - 2);
        if (body.key === "mute") sonos.muted = !sonos.muted;
        if (body.key === "home") app = "";
        return { ok: true, sonos: { ...sonos } };
      case "/api/state":
        return { app, playing: null, keyboard: "", autostart, sonos: { ...sonos } };
      case "/api/apps":
        return { apps: APPS, favorites };
      case "/api/favorites":
        favorites = body.favorites;
        return { favorites };
      case "/api/launch":
        app = (APPS.find((a) => a.id === body.id) || {}).name || app;
        return { ok: true };
      case "/api/settings":
        return { autostart };
      case "/api/autostart":
        autostart = !!body.enabled;
        return { autostart };
      default: // text, power
        return { ok: true };
    }
  };

  const realFetch = window.fetch.bind(window);
  window.fetch = (input, opts = {}) => {
    const path = typeof input === "string" ? input : input.url;
    if (!path.startsWith("/api/")) return realFetch(input, opts);
    const body = opts.body ? JSON.parse(opts.body) : {};
    const data = reply(path, body);
    return new Promise((r) => setTimeout(() => r(new Response(JSON.stringify(data), {
      status: 200, headers: { "Content-Type": "application/json" } })), 80));
  };

  // The touch-drag connection: accept and ignore everything.
  window.WebSocket = class {
    constructor() { this.readyState = 1; }
    send() {}
    close() {}
  };
  window.WebSocket.OPEN = 1;
})();
