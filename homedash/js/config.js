// Settings for the dashboard. Names, addresses and lists live here, not in the panels.

export const CONFIG = {
  // "mock" = pretend devices. "ha" = real devices through Home Assistant.
  // Override for one visit by adding ?backend=mock or ?backend=ha to the address.
  backend: "mock",


  // Demo: pretend copy of the Apple TV remote page.
  remoteUrl: "remote/",

  light: {
    name: "Living Room Lamp",
    kelvinMin: 1500, // LIFX A19 product page: 1500 to 9000 K (to test on the real bulb)
    kelvinMax: 9000,
  },

  lava: { name: "Lava Lamp" },

  blacklight: { name: "Bedroom Blacklight" },

  sonos: {
    rooms: {
      living_room: "Living Room",
      bedroom: "Bedroom",
      turntable: "Turntable",
      roam: "Roam 2",
    },
    // Rooms that can join either source. Bedroom shows on the main screen and full view;
    // the rest show only in the full view.
    extraRooms: ["bedroom", "roam"],
    volumeStep: 2, // same step as the existing remote
  },

    apps: [
    { id: "youtube", name: "YouTube" },
    { id: "netflix", name: "Netflix" },
    { id: "hulu", name: "Hulu" },
    { id: "plex", name: "Plex" },
    { id: "disney", name: "Disney+" },
  ],

  // Sample of the 369 LIFX theme names listed in the Home Assistant LIFX docs.
  // The full list comes from Home Assistant in Phase 2.
  themes: ["aurora", "ocean", "arctic", "neon", "party", "jazz", "monet", "japan", "christmas", "thanksgiving"],

  // Apple TV app-launch sequence timing.
  wakeTimeoutMs: 15000,
  launchRetries: 5,
  launchRetryDelayMs: 1500,
};
