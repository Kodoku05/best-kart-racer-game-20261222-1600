// Item boxes and the five comeback items. What you draw depends on
// your race position: leaders get defence, the back of the pack gets
// the race-flipping Starfruit — that is what keeps all 8 karts in it.

export const ITEMS = {
  chili:   { name: "Turbo Chili",  blurb: "instant boost" },
  coconut: { name: "Coconut",      blurb: "fires ahead, spins one" },
  slick:   { name: "Papaya Slick", blurb: "dropped behind you" },
  shield:  { name: "Bubble Shield", blurb: "blocks one hit" },
  star:    { name: "Starfruit",    blurb: "fast + untouchable" },
};

// Position-weighted draw table (position 1 = leader, 8 = last).
const TABLES = [
  ["slick", "slick", "shield", "coconut", "chili"],
  ["coconut", "slick", "shield", "chili", "coconut"],
  ["coconut", "chili", "shield", "slick", "coconut"],
  ["chili", "coconut", "shield", "star", "chili"],
  ["chili", "star", "coconut", "chili", "shield"],
  ["star", "chili", "chili", "coconut", "star"],
  ["star", "chili", "star", "coconut", "chili"],
  ["star", "star", "chili", "star", "coconut"],
];

export function drawItem(position, rand = Math.random) {
  const table = TABLES[Math.max(0, Math.min(7, position - 1))];
  return table[Math.floor(rand() * table.length)];
}

export class ItemBoxRow {
  constructor(x, y, angle) {
    this.boxes = [-66, -22, 22, 66].map((lat) => ({
      x: x + Math.cos(angle + Math.PI / 2) * lat,
      y: y + Math.sin(angle + Math.PI / 2) * lat,
      taken: 0,
    }));
  }

  update(dt) {
    for (const b of this.boxes) if (b.taken > 0) b.taken = Math.max(0, b.taken - dt);
  }

  // Returns true when a kart collects a live box.
  tryPickup(kart) {
    if (kart.item || kart.roulette > 0) return false;
    for (const b of this.boxes) {
      if (b.taken === 0 && (kart.x - b.x) ** 2 + (kart.y - b.y) ** 2 < 34 ** 2) {
        b.taken = 6;
        kart.roulette = 0.9;
        return true;
      }
    }
    return false;
  }
}

export class Projectile {
  constructor(owner, x, y, angle) {
    this.owner = owner;
    this.x = x; this.y = y;
    this.vx = Math.cos(angle) * 640;
    this.vy = Math.sin(angle) * 640;
    this.life = 4.5;
    this.spin = 0;
  }

  update(dt, karts, onHit) {
    this.life -= dt;
    this.spin += dt * 14;
    // Gentle homing toward the nearest kart ahead of the owner.
    let best = null, bestD = 460;
    for (const k of karts) {
      if (k === this.owner || k.finished) continue;
      const d = Math.hypot(k.x - this.x, k.y - this.y);
      if (d < bestD) { bestD = d; best = k; }
    }
    if (best) {
      const want = Math.atan2(best.y - this.y, best.x - this.x);
      const now = Math.atan2(this.vy, this.vx);
      let diff = want - now;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      const turned = now + Math.max(-1.5 * dt, Math.min(1.5 * dt, diff));
      const speed = Math.hypot(this.vx, this.vy);
      this.vx = Math.cos(turned) * speed;
      this.vy = Math.sin(turned) * speed;
    }
    this.x += this.vx * dt;
    this.y += this.vy * dt;
    for (const k of karts) {
      if (k === this.owner) continue;
      if ((k.x - this.x) ** 2 + (k.y - this.y) ** 2 < 30 ** 2) {
        onHit(k, this.owner);
        this.life = 0;
        break;
      }
    }
    return this.life > 0;
  }
}

export class Slick {
  constructor(owner, x, y) {
    this.owner = owner;
    this.x = x; this.y = y;
    this.life = 22;
    this.armTime = 1.2; // cannot spin its own dropper right away
  }

  update(dt, karts, onHit) {
    this.life -= dt;
    this.armTime -= dt;
    for (const k of karts) {
      if (k === this.owner && this.armTime > 0) continue;
      if ((k.x - this.x) ** 2 + (k.y - this.y) ** 2 < 30 ** 2) {
        onHit(k, this.owner);
        this.life = 0;
        break;
      }
    }
    return this.life > 0;
  }
}
