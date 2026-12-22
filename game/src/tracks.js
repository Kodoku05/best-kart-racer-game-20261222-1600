// Track definitions and spline geometry for Mango Drift GP.
// Each track is a closed Catmull-Rom loop through control points; the
// racing surface, minimap, AI line and lap progress all read the same
// sampled centreline, so what you see is exactly what the game measures.

export const TRACK_WIDTH = 196;
export const SAMPLES = 720;

export const TRACKS = [
  {
    id: "papaya-bay",
    name: "Papaya Bay Circuit",
    sub: "Sunset coast · beach shortcut",
    laps: 3,
    theme: {
      ground: "#69b455", groundAlt: "#5da84c", sand: "#f2d492",
      water: "#2e9fc4", road: "#4a4a58", roadEdge: "#f4f1e6",
      accent: "#ff7847", tree: "#2e7d46", trunk: "#8a5a33",
    },
    points: [
      [420, 980], [520, 640], [900, 470], [1300, 560], [1560, 380],
      [1980, 420], [2240, 700], [2050, 1020], [2260, 1300], [1900, 1520],
      [1450, 1400], [1180, 1620], [760, 1560], [470, 1330],
    ],
    // Dirt cut across the bay hairpin: find it, risk the sand, gain ~2 s.
    shortcut: { from: 0.565, to: 0.665 },
    itemRows: [0.08, 0.42, 0.72, 0.16],
    boostPads: [0.3, 0.62, 0.83],
  },
  {
    id: "tamarind-ridge",
    name: "Tamarind Ridge",
    sub: "Switchbacks · cliff shortcut",
    laps: 3,
    theme: {
      ground: "#7fae56", groundAlt: "#739e4c", sand: "#d9c08a",
      water: "#3d7ea6", road: "#51464e", roadEdge: "#ffe9c9",
      accent: "#ffd166", tree: "#38663c", trunk: "#6e4a2f",
    },
    points: [
      [480, 1200], [760, 820], [620, 460], [1020, 330], [1400, 520],
      [1760, 330], [2160, 520], [2050, 900], [2320, 1180], [1980, 1460],
      [1560, 1330], [1300, 1600], [860, 1560], [540, 1420],
    ],
    shortcut: { from: 0.2, to: 0.3 },
    itemRows: [0.12, 0.38, 0.58, 0.86],
    boostPads: [0.26, 0.5, 0.78],
  },
  {
    id: "lantern-market",
    name: "Lantern Market GP",
    sub: "Night bazaar · tight alleys",
    laps: 3,
    theme: {
      ground: "#3d4a72", groundAlt: "#36436a", sand: "#8a7a5c",
      water: "#274b73", road: "#3c3c4c", roadEdge: "#ffd98a",
      accent: "#ff5d8f", tree: "#2c5f4a", trunk: "#5c4033",
    },
    points: [
      [520, 1050], [700, 650], [1120, 720], [1330, 420], [1750, 500],
      [1980, 820], [2280, 760], [2220, 1200], [1840, 1330], [1620, 1620],
      [1180, 1500], [900, 1680], [560, 1460],
    ],
    shortcut: { from: 0.68, to: 0.78 },
    itemRows: [0.18, 0.45, 0.66, 0.92],
    boostPads: [0.34, 0.6, 0.88],
  },
];

function catmullRom(p0, p1, p2, p3, t) {
  const t2 = t * t, t3 = t2 * t;
  return [
    0.5 * ((2 * p1[0]) + (-p0[0] + p2[0]) * t +
      (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 +
      (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3),
    0.5 * ((2 * p1[1]) + (-p0[1] + p2[1]) * t +
      (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 +
      (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3),
  ];
}

// Sample the closed loop into SAMPLES evenly-indexed centreline points
// with tangent, normal and curvature (curvature drives AI braking).
export function buildCentreline(track) {
  const pts = track.points, n = pts.length, out = [];
  for (let i = 0; i < SAMPLES; i++) {
    const f = (i / SAMPLES) * n, seg = Math.floor(f) % n, t = f - Math.floor(f);
    const [x, y] = catmullRom(
      pts[(seg - 1 + n) % n], pts[seg], pts[(seg + 1) % n], pts[(seg + 2) % n], t);
    out.push({ x, y, tx: 0, ty: 0, nx: 0, ny: 0, curv: 0 });
  }
  for (let i = 0; i < SAMPLES; i++) {
    const a = out[(i - 2 + SAMPLES) % SAMPLES], b = out[(i + 2) % SAMPLES];
    const dx = b.x - a.x, dy = b.y - a.y, len = Math.hypot(dx, dy) || 1;
    out[i].tx = dx / len; out[i].ty = dy / len;
    out[i].nx = -out[i].ty; out[i].ny = out[i].tx;
  }
  for (let i = 0; i < SAMPLES; i++) {
    const a = out[(i - 6 + SAMPLES) % SAMPLES], b = out[(i + 6) % SAMPLES];
    const cross = a.tx * b.ty - a.ty * b.tx;
    out[i].curv = Math.abs(cross);
  }
  return out;
}

export function pointAt(line, frac, lateral = 0) {
  const idx = ((Math.round(frac * SAMPLES) % SAMPLES) + SAMPLES) % SAMPLES;
  const p = line[idx];
  return { x: p.x + p.nx * lateral, y: p.y + p.ny * lateral, idx, angle: Math.atan2(p.ty, p.tx) };
}

export function distanceToSegment(px, py, ax, ay, bx, by) {
  const dx = bx - ax, dy = by - ay;
  const len2 = dx * dx + dy * dy || 1;
  let t = ((px - ax) * dx + (py - ay) * dy) / len2;
  t = Math.max(0, Math.min(1, t));
  const cx = ax + dx * t, cy = ay + dy * t;
  return { dist: Math.hypot(px - cx, py - cy), t, cx, cy };
}

// Deterministic scenery scatter (seeded, so screenshots are stable):
// palms, trees, rocks and tents placed clear of the racing surface.
export function scatterScenery(line, track, seed = 7) {
  let s = seed * 2654435761 % 4294967296;
  const rand = () => { s = (s * 1664525 + 1013904223) % 4294967296; return s / 4294967296; };
  const items = [];
  const kinds = ["palm", "tree", "tree", "rock", "tent", "palm", "bush"];
  for (let i = 0; i < 340 && items.length < 190; i++) {
    const x = 120 + rand() * 2560, y = 120 + rand() * 1760;
    let clear = true;
    for (let j = 0; j < SAMPLES; j += 6) {
      const p = line[j];
      if ((p.x - x) ** 2 + (p.y - y) ** 2 < (TRACK_WIDTH / 2 + 95) ** 2) { clear = false; break; }
    }
    if (clear) items.push({ kind: kinds[Math.floor(rand() * kinds.length)], x, y, r: 16 + rand() * 26, hue: rand() });
  }
  return items;
}
