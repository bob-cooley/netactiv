// The panels shown on the dashboard, in order. A new device type = a new file here.
// Each panel has small(body) and full(body); each returns an update(state) function.

import { appletv } from "./appletv.js";
import { sonos } from "./sonos.js";
import { lights } from "./lights.js";

export const PANELS = [appletv, sonos, lights];
