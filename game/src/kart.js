// Kart physics, drift-boost handling, rival AI and lap progress.
// A kart is a heading + velocity pair: grip pulls velocity toward the
// heading, drifting loosens that grip and charges a boost, and a hit
// spins the kart exactly once before control returns.

import { SAMPLES, TRACK_WIDTH, distanceToSegment } from "./tracks.js";
import { drawItem } from "./items.js";

export const RACERS = [
  { name: "YOU",    color: "#ff7847", dark: "#c74e24", helmet: "#ffd166" },
  { name: "PIPPA",  color: "#ef476f", dark: "#b02a4c", helmet: "#ffffff" },
  { name: "BRUNO",  color: "#118ab2", dark: "#0b5f7c", helmet: "#ffd166" },
  { name: "SUKI",   color: "#9b5de5", dark: "#6d3bb0", helmet: "#f1fa8c" },
  { name: "OTTO",   color: "#06d6a0", dark: "#04916d", helmet: "#073b4c" },
  { name: "MIRA",   color: "#f4d35e", dark: "#c29a2e", helmet: "#ef476f" },
  { name: "KOBO",   color: "#4cc9f0", dark: "#2b8ab0", helmet: "#ffffff" },
  { name: "TILDA",  color: "#f15bb5", dark: "#b03a84", helmet: "#00f5d4" },
];

const TOP_SPEED = 385;       // px/s on tarmac
const BOOST_SPEED = 545;
const ACCEL = 330;
const TURN_RATE = 2.55;      // rad/s at full lock

export class Kart {
  constructor(index, x, y, angle, progress) {
    const spec = RACERS[index];
    this.index = index;
    this.name = spec.name;
    this.color = spec.color;
    this.dark = spec.dark;
    this.helmet = spec.helmet;
    this.isPlayer = index === 0;
    this.x = x; this.y = y;
    this.angle = angle;
    this.vx = 0; this.vy = 0;
    this.steerVisual = 0;
    this.progress = progress;      // in centreline samples, may be negative on the grid
    this.lastIdx = ((Math.round(progress) % SAMPLES) + SAMPLES) % SAMPLES;
    this.lap = 1;
    this.position = index + 1;
    this.item = null;
    this.roulette = 0;
    this.boost = 0;
    this.spin = 0;
    this.shield = 0;
    this.star = 0;
    this.driftDir = 0;
    this.driftCharge = 0;
    this.offroad = false;
    this.finished = false;
    this.finishTime = null;
    this.lapStart = 0;
    this.bestLap = null;
    this.aiSkill = 0.9 + ((index * 37) % 10) / 90;   // 0.90–1.00
    this.aiOffset = ((index * 53) % 90) - 45;
    this.aiItemTimer = 3 + index;
    this.wrongWay = false;
  }

  get speed() { return Math.hypot(this.vx, this.vy); }
  get forwardSpeed() { return this.vx * Math.cos(this.angle) + this.vy * Math.sin(this.angle); }

  // Surface under the kart: tarmac, shortcut dirt, or slow ground.
  surfaceAt(world) {
    const near = world.nearestSample(this);
    const p = world.line[near.idx];
    const lateral = (this.x - p.x) * p.nx + (this.y - p.y) * p.ny;
    if (Math.abs(lateral) <= TRACK_WIDTH / 2) return { kind: "road", lateral, idx: near.idx };
    const cut = world.shortcutSegment();
    const d = distanceToSegment(this.x, this.y, cut.ax, cut.ay, cut.bx, cut.by);
    if (d.dist <= 82) return { kind: "dirt", lateral, idx: near.idx };
    return { kind: "offroad", lateral, idx: near.idx };
  }

  update(dt, world, control, events) {
    const surface = this.surfaceAt(world);
    this.offroad = surface.kind === "offroad";

    if (this.roulette > 0) {
      this.roulette -= dt;
      if (this.roulette <= 0) {
        this.item = drawItem(this.position);
        if (this.isPlayer) events.pickup(this);
      }
    }
    this.boost = Math.max(0, this.boost - dt);
    this.shield = Math.max(0, this.shield - dt);
    this.star = Math.max(0, this.star - dt);

    if (this.spin > 0) {
      this.spin -= dt;
      this.angle += dt * 11;
      this.vx *= Math.pow(0.12, dt);
      this.vy *= Math.pow(0.12, dt);
      this.x += this.vx * dt;
      this.y += this.vy * dt;
      this.trackProgress(world, events);
      return;
    }

    const topSpeed = (this.boost > 0 || this.star > 0 ? BOOST_SPEED : TOP_SPEED) *
      (surface.kind === "offroad" ? 0.42 : surface.kind === "dirt" ? 0.9 : 1) *
      (this.isPlayer ? 1 : this.aiSkill * world.rubberBand(this));
    const fwd = this.forwardSpeed;

    // Steering bites harder at speed; drifting turns sharper and
    // charges a boost that fires when the drift is released.
    const steer = control.steer;
    this.steerVisual += (steer - this.steerVisual) * Math.min(1, dt * 10);
    const speedFactor = Math.min(1, Math.abs(fwd) / 130);
    const wantDrift = control.drift && steer !== 0 && fwd > 190 && surface.kind !== "offroad";
    if (wantDrift && this.driftDir === 0) { this.driftDir = Math.sign(steer); this.driftCharge = 0; }
    if (this.driftDir !== 0) {
      if (!control.drift || fwd < 120) {
        if (this.driftCharge > 0.55) {
          this.boost = Math.max(this.boost, this.driftCharge > 1.25 ? 1.15 : 0.65);
          if (this.isPlayer) events.driftBoost(this.driftCharge > 1.25 ? 2 : 1);
        }
        this.driftDir = 0; this.driftCharge = 0;
      } else {
        this.driftCharge += dt;
      }
    }
    const turn = TURN_RATE * (this.driftDir !== 0 ? 1.55 : 1) * speedFactor;
    this.angle += steer * turn * dt * (fwd < 0 ? -1 : 1);

    // Throttle along the heading, then grip: velocity is pulled toward
    // the heading direction (less while drifting, so the kart slides).
    if (control.throttle > 0) {
      const push = ACCEL * (fwd < topSpeed ? 1 : 0.15) * dt;
      this.vx += Math.cos(this.angle) * push;
      this.vy += Math.sin(this.angle) * push;
    } else if (control.throttle < 0) {
      const brake = fwd > 12 ? 520 : 190;
      this.vx -= Math.cos(this.angle) * brake * dt;
      this.vy -= Math.sin(this.angle) * brake * dt;
    }
    const grip = this.driftDir !== 0 ? 2.1 : 7.5;
    const along = this.forwardSpeed;
    const tx = Math.cos(this.angle) * along, ty = Math.sin(this.angle) * along;
    const pull = Math.min(1, grip * dt);
    this.vx += (tx - this.vx) * pull;
    this.vy += (ty - this.vy) * pull;

    // Drag toward the surface top speed; boost decays back smoothly.
    const sp = this.speed;
    const dragCap = topSpeed + (this.boost > 0 ? 60 : 0);
    if (sp > dragCap) {
      const k = Math.max(dragCap / sp, 1 - dt * 1.6);
      this.vx *= k; this.vy *= k;
    }
    const rolling = Math.pow(surface.kind === "offroad" ? 0.35 : 0.82, dt);
    if (control.throttle === 0) { this.vx *= rolling; this.vy *= rolling; }

    this.x += this.vx * dt;
    this.y += this.vy * dt;
    this.keepOnIsland(world);
    this.trackProgress(world, events);
  }

  // Soft barrier well outside the road so nobody gets lost, while the
  // shortcut and grass cuts stay legal (just slow).
  keepOnIsland(world) {
    const near = world.nearestSample(this);
    const p = world.line[near.idx];
    const lateral = (this.x - p.x) * p.nx + (this.y - p.y) * p.ny;
    const limit = TRACK_WIDTH / 2 + 210;
    if (Math.abs(lateral) > limit) {
      const cut = world.shortcutSegment();
      const d = distanceToSegment(this.x, this.y, cut.ax, cut.ay, cut.bx, cut.by);
      if (d.dist > 120) {
        const over = Math.abs(lateral) - limit;
        this.x -= p.nx * Math.sign(lateral) * over;
        this.y -= p.ny * Math.sign(lateral) * over;
        this.vx *= 0.6; this.vy *= 0.6;
      }
    }
  }

  trackProgress(world, events) {
    const near = world.nearestSample(this);
    let delta = near.idx - this.lastIdx;
    if (delta > SAMPLES / 2) delta -= SAMPLES;
    if (delta < -SAMPLES / 2) delta += SAMPLES;
    this.lastIdx = near.idx;
    const before = this.progress;
    this.progress += delta;
    this.wrongWay = delta < -2 && this.speed > 60;

    const lapsTotal = world.track.laps;
    const lapNow = Math.floor(this.progress / SAMPLES) + 1;
    if (lapNow > this.lap && before >= 0) {
      const lapTime = world.raceTime - this.lapStart;
      if (this.bestLap === null || lapTime < this.bestLap) this.bestLap = lapTime;
      this.lapStart = world.raceTime;
      if (lapNow > lapsTotal && !this.finished) {
        this.finished = true;
        this.finishTime = world.raceTime;
        events.finish(this);
      } else if (this.isPlayer) {
        events.lap(lapNow, lapsTotal);
      }
    }
    this.lap = Math.max(1, Math.min(lapsTotal, lapNow));
  }

  // One hit = one spin. Shield or Starfruit eats the hit instead.
  takeHit(events) {
    if (this.spin > 0 || this.finished) return false;
    if (this.star > 0) return false;
    if (this.shield > 0) {
      this.shield = 0;
      if (this.isPlayer) events.shieldPop();
      return false;
    }
    this.spin = 1.15;
    this.boost = 0;
    this.driftDir = 0;
    this.driftCharge = 0;
    if (this.isPlayer) events.hit();
    return true;
  }
}

// Rival brain: chase a point on the racing line ahead, brake for
// curvature, drift the long bends, spend items like a racer would.
export function aiControl(kart, world, dt, events) {
  const line = world.line;
  const lookAhead = 26 + Math.floor(kart.speed / 14);
  const idx = ((kart.lastIdx + lookAhead) % SAMPLES + SAMPLES) % SAMPLES;
  const p = line[idx];
  // Racing line: swing wide before a bend, clip the inside through it.
  const bend = line[(idx + 30) % SAMPLES];
  const bendSide = Math.sign(p.tx * bend.ty - p.ty * bend.tx) || 1;
  const lateral = kart.aiOffset * 0.5 - bendSide * Math.min(52, bend.curv * 260);
  const tx = p.x + p.nx * lateral, ty = p.y + p.ny * lateral;
  const want = Math.atan2(ty - kart.y, tx - kart.x);
  let diff = want - kart.angle;
  while (diff > Math.PI) diff -= Math.PI * 2;
  while (diff < -Math.PI) diff += Math.PI * 2;
  const steer = Math.max(-1, Math.min(1, diff * 2.4));
  const sharp = Math.max(p.curv, bend.curv);
  const throttle = sharp > 0.16 && kart.speed > 300 ? 0 : 1;
  const drift = sharp > 0.075 && kart.speed > 265 && Math.abs(steer) > 0.45;

  kart.aiItemTimer -= dt;
  if (kart.item && kart.aiItemTimer <= 0) {
    kart.aiItemTimer = 4 + Math.random() * 5;
    events.useItem(kart);
  }
  if (Math.random() < dt * 0.05) kart.aiOffset = (Math.random() * 110) - 55;
  return { steer, throttle, drift };
}
