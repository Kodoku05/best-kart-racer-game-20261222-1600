// Mango Drift GP — game state, race loop, collisions, item use,
// menu/results flow and deterministic screenshot staging (?shot=…).
// Original kart racer: 8 karts, 3 tracks, drift-boosts, position-
// weighted comeback items and a dirt shortcut on every circuit.

import { TRACKS, SAMPLES, TRACK_WIDTH, buildCentreline, pointAt, scatterScenery } from "./tracks.js";
import { Kart, aiControl } from "./kart.js";
import { ItemBoxRow, Projectile, Slick, ITEMS } from "./items.js";
import { Renderer, VIEW_W, VIEW_H } from "./render.js";
import { Input } from "./input.js";
import { GameAudio } from "./audio.js";

const canvas = document.getElementById("game");
const renderer = new Renderer(canvas);
const input = new Input(canvas);
const audio = new GameAudio();

class Game {
  constructor() {
    this.phase = "menu"; // menu | countdown | race | paused | results
    this.selectedTrack = 0;
    this.trackCards = TRACKS.map((track, i) => ({
      track, line: buildCentreline(track),
      x: 92 + i * 386, y: 216, w: 348, h: 246,
    }));
    this.startButton = { x: VIEW_W / 2 - 190, y: 500, w: 380, h: 74 };
    this.loadTrack(0);
    this.banner = "";
    this.bannerTime = 0;
    this.snapCamera = true;
  }

  loadTrack(index) {
    this.track = TRACKS[index];
    this.line = buildCentreline(this.track);
    this.scenery = scatterScenery(this.line, this.track, index + 3);
    this.itemRows = this.track.itemRows.map((frac) => {
      const p = pointAt(this.line, frac);
      return new ItemBoxRow(p.x, p.y, p.angle);
    });
    this.boostPads = this.track.boostPads.flatMap((frac) =>
      [-48, 48].map((lat) => {
        const p = pointAt(this.line, frac, lat);
        return { x: p.x, y: p.y, angle: p.angle };
      }));
    this.projectiles = [];
    this.slicks = [];
    this.particles = [];
    this.skidMarks = [];
    this.raceTime = 0;
    this.countdown = 0;
    this.placeOnGrid();
  }

  // Two staggered columns of four behind the start line; player P5,
  // so the first lap is a fight through the pack, not a parade.
  placeOnGrid() {
    const order = [1, 2, 3, 4, 0, 5, 6, 7];
    this.karts = [];
    order.forEach((racerIndex, slot) => {
      const row = Math.floor(slot / 2), col = slot % 2;
      const back = 46 + row * 74;
      const lateral = col === 0 ? -52 : 52;
      const idx = ((SAMPLES - Math.round(back / 4.4)) % SAMPLES + SAMPLES) % SAMPLES;
      const p = this.line[idx];
      const kart = new Kart(
        racerIndex,
        p.x + p.nx * lateral, p.y + p.ny * lateral,
        Math.atan2(p.ty, p.tx), -Math.round(back / 4.4));
      kart.lastIdx = idx;
      kart.position = slot + 1;
      this.karts.push(kart);
    });
    this.karts.sort((a, b) => a.index - b.index);
    this.player = this.karts[0];
    this.standings = [...this.karts].sort((a, b) => b.progress - a.progress);
    this.snapCamera = true;
  }

  shortcutSegment() {
    const a = pointAt(this.line, this.track.shortcut.from);
    const b = pointAt(this.line, this.track.shortcut.to);
    return { ax: a.x, ay: a.y, bx: b.x, by: b.y };
  }

  // Nearest centreline sample, searched in a window around the kart's
  // last index so progress never teleports to a parallel straight.
  nearestSample(kart) {
    let best = kart.lastIdx, bestD = Infinity;
    for (let off = -46; off <= 150; off++) {
      const idx = ((kart.lastIdx + off) % SAMPLES + SAMPLES) % SAMPLES;
      const p = this.line[idx];
      const d = (kart.x - p.x) ** 2 + (kart.y - p.y) ** 2;
      if (d < bestD) { bestD = d; best = idx; }
    }
    return { idx: best, dist: Math.sqrt(bestD) };
  }

  // Mild rubber-banding keeps the pack honest without deciding races:
  // rivals far behind gain up to 6%, leaders ease off by up to 4%.
  rubberBand(kart) {
    const gap = (this.player.progress - kart.progress) / SAMPLES;
    return 1 + Math.max(-0.04, Math.min(0.06, gap * 0.22));
  }

  startRace() {
    this.loadTrack(this.selectedTrack);
    this.phase = "countdown";
    this.countdown = 3.6;
    this.lastCount = 4;
    this.banner = "";
    audio.unlock();
  }

  showBanner(text, seconds = 1.9) {
    this.banner = text;
    this.bannerTime = seconds;
  }

  events() {
    return {
      pickup: (kart) => { if (kart.isPlayer) audio.pickup(); },
      driftBoost: (level) => audio.driftBoost(level),
      hit: () => audio.hit(),
      shieldPop: () => audio.shieldPop(),
      lap: (lap, total) => {
        if (lap === total) { this.showBanner("FINAL LAP!"); audio.finalLap(); }
        else { this.showBanner(`LAP ${lap}/${total}`); audio.lap(); }
      },
      finish: (kart) => {
        if (kart.isPlayer) {
          this.phase = "results";
          this.updateStandings();
          audio.finish();
        }
      },
      useItem: (kart) => this.useItem(kart),
    };
  }

  useItem(kart) {
    if (!kart.item || kart.spin > 0) return;
    const item = kart.item;
    kart.item = null;
    if (item === "chili") {
      kart.boost = Math.max(kart.boost, 1.5);
      if (kart.isPlayer) audio.boost();
      this.burst(kart.x, kart.y, "#ff7847", 16);
    } else if (item === "coconut") {
      const x = kart.x + Math.cos(kart.angle) * 42;
      const y = kart.y + Math.sin(kart.angle) * 42;
      this.projectiles.push(new Projectile(kart, x, y, kart.angle));
      if (kart.isPlayer) audio.fire();
    } else if (item === "slick") {
      const x = kart.x - Math.cos(kart.angle) * 44;
      const y = kart.y - Math.sin(kart.angle) * 44;
      this.slicks.push(new Slick(kart, x, y));
      if (kart.isPlayer) audio.click();
    } else if (item === "shield") {
      kart.shield = 9;
      if (kart.isPlayer) audio.shieldPop();
    } else if (item === "star") {
      kart.star = 6.5;
      kart.boost = Math.max(kart.boost, 6.5);
      if (kart.isPlayer) audio.boost();
      this.burst(kart.x, kart.y, "#ffd166", 22);
    }
  }

  burst(x, y, color, count) {
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2, sp = 40 + Math.random() * 150;
      this.particles.push({
        x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp,
        r: 2.5 + Math.random() * 4, color,
        life: 0.55 + Math.random() * 0.4, maxLife: 0.9,
      });
    }
  }

  updateStandings() {
    this.standings = [...this.karts].sort((a, b) => {
      if (a.finished && b.finished) return a.finishTime - b.finishTime;
      if (a.finished) return -1;
      if (b.finished) return 1;
      return b.progress - a.progress;
    });
    this.standings.forEach((kart, i) => { kart.position = i + 1; });
  }

  playerControl() {
    let steer = input.steer;
    // Mouse steering: hold the button and the kart aims at the pointer.
    if (input.mouse.down && steer === 0) {
      const wx = renderer.camX + (input.mouse.x - VIEW_W / 2);
      const wy = renderer.camY + (input.mouse.y - VIEW_H / 2);
      const want = Math.atan2(wy - this.player.y, wx - this.player.x);
      let diff = want - this.player.angle;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      steer = Math.max(-1, Math.min(1, diff * 2.2));
    }
    const throttle = input.mouse.down && input.throttle === 0 ? 1 : input.throttle;
    return { steer, throttle, drift: input.drifting };
  }

  step(dt) {
    const events = this.events();
    if (this.phase === "countdown") {
      this.countdown -= dt;
      const count = Math.ceil(this.countdown - 0.6);
      if (count !== this.lastCount && count >= 0) {
        this.lastCount = count;
        this.showBanner(count === 0 ? "GO!" : String(count), count === 0 ? 1.1 : 0.85);
        audio.countdown(count === 0);
      }
      if (this.countdown <= 0.6) {
        this.phase = "race";
        for (const kart of this.karts) kart.lapStart = 0;
      }
      return;
    }
    if (this.phase !== "race") return;

    this.raceTime += dt;
    for (const kart of this.karts) {
      const control = kart.isPlayer
        ? this.playerControl()
        : aiControl(kart, this, dt, events);
      const prevX = kart.x, prevY = kart.y;
      kart.update(dt, this, control, events);
      if (kart.driftDir !== 0 && kart.speed > 200) {
        this.skidMarks.push({ x1: prevX, y1: prevY, x2: kart.x, y2: kart.y, life: 2.6 });
        if (Math.random() < 0.75) {
          this.particles.push({
            x: kart.x - Math.cos(kart.angle) * 22, y: kart.y - Math.sin(kart.angle) * 22,
            vx: -kart.vx * 0.12, vy: -kart.vy * 0.12 - 22,
            r: 5 + Math.random() * 6,
            color: kart.driftCharge > 1.25 ? "#ff9e47" : kart.driftCharge > 0.55 ? "#7fd8ff" : "#e8e8f0",
            life: 0.5, maxLife: 0.5,
          });
        }
      }
      if ((kart.boost > 0 || kart.star > 0) && Math.random() < 0.6) {
        this.particles.push({
          x: kart.x - Math.cos(kart.angle) * 30, y: kart.y - Math.sin(kart.angle) * 30,
          vx: -kart.vx * 0.25, vy: -kart.vy * 0.25,
          r: 4 + Math.random() * 5, color: "#ffb347", life: 0.34, maxLife: 0.34,
        });
      }
    }

    // Kart-to-kart contact: soft separation; a Starfruit kart spins
    // whoever it touches, exactly once per touch.
    for (let i = 0; i < this.karts.length; i++) {
      for (let j = i + 1; j < this.karts.length; j++) {
        const a = this.karts[i], b = this.karts[j];
        const dx = b.x - a.x, dy = b.y - a.y;
        const d2 = dx * dx + dy * dy;
        if (d2 < 46 ** 2 && d2 > 0.01) {
          const d = Math.sqrt(d2), push = (46 - d) / 2;
          const ux = dx / d, uy = dy / d;
          a.x -= ux * push; a.y -= uy * push;
          b.x += ux * push; b.y += uy * push;
          if (a.star > 0 && b.star === 0) b.takeHit(events);
          if (b.star > 0 && a.star === 0) a.takeHit(events);
        }
      }
    }

    for (const row of this.itemRows) {
      row.update(dt);
      for (const kart of this.karts) row.tryPickup(kart);
    }
    for (const pad of this.boostPads) {
      for (const kart of this.karts) {
        if ((kart.x - pad.x) ** 2 + (kart.y - pad.y) ** 2 < 46 ** 2 && kart.boost < 0.4) {
          kart.boost = Math.max(kart.boost, 0.85);
          if (kart.isPlayer) audio.boost();
        }
      }
    }
    const onHit = (kart) => {
      if (kart.takeHit(events)) this.burst(kart.x, kart.y, "#ffffff", 14);
    };
    this.projectiles = this.projectiles.filter((p) => p.update(dt, this.karts, onHit));
    this.slicks = this.slicks.filter((s) => s.update(dt, this.karts, onHit));
    this.particles = this.particles.filter((p) => {
      p.life -= dt; p.x += p.vx * dt; p.y += p.vy * dt;
      return p.life > 0;
    });
    this.skidMarks = this.skidMarks.filter((m) => (m.life -= dt) > 0);
    if (this.skidMarks.length > 420) this.skidMarks.splice(0, this.skidMarks.length - 420);
    this.updateStandings();
  }

  handleUi(pressed) {
    if (pressed.mute) toggleMute();
    if (this.phase === "menu") {
      if (pressed.click) {
        audio.unlock(); audio.click();
        this.trackCards.forEach((card, i) => {
          if (input.mouse.x >= card.x && input.mouse.x <= card.x + card.w &&
              input.mouse.y >= card.y && input.mouse.y <= card.y + card.h) {
            this.selectedTrack = i;
            this.loadTrack(i);
          }
        });
        const b = this.startButton;
        if (input.mouse.x >= b.x && input.mouse.x <= b.x + b.w &&
            input.mouse.y >= b.y && input.mouse.y <= b.y + b.h) this.startRace();
      }
      if (pressed.item) this.startRace();
    } else if (this.phase === "race" || this.phase === "countdown") {
      if (pressed.item && this.phase === "race") this.useItem(this.player);
      if (pressed.pause) this.phase = "paused";
      if (pressed.restart) this.startRace();
    } else if (this.phase === "paused") {
      if (pressed.pause) this.phase = "race";
      if (pressed.restart) this.startRace();
    } else if (this.phase === "results") {
      if (pressed.restart || pressed.item) this.startRace();
      if (pressed.pause) { this.phase = "menu"; this.loadTrack(this.selectedTrack); }
      if (pressed.click) this.startRace();
    }
  }

  draw() {
    renderer.time += 1 / 60;
    if (this.phase === "menu") {
      renderer.drawMenu(this);
      return;
    }
    renderer.drawWorld(this);
    renderer.drawHud(this);
    if (this.phase === "results") renderer.drawResults(this);
  }
}

const game = new Game();

// Deterministic staging for the entry screenshots: real game states,
// set up through the same code paths a race uses, then frozen.
function stageShot(name) {
  game.selectedTrack = 0;
  game.loadTrack(0);
  const place = (kart, frac, lateral, speed) => {
    const p = pointAt(game.line, frac, lateral);
    kart.x = p.x; kart.y = p.y; kart.angle = p.angle;
    kart.vx = Math.cos(p.angle) * speed;
    kart.vy = Math.sin(p.angle) * speed;
    kart.lastIdx = p.idx;
    kart.progress = Math.round(frac * SAMPLES);
  };
  if (name === "grid") {
    game.phase = "countdown";
    game.banner = "3"; game.bannerTime = 2;
    game.player.item = null;
  } else if (name === "cover") {
    game.phase = "race";
    game.raceTime = 38.42;
    const spots = [
      [0.404, -34, 392], [0.426, 30, 380], [0.417, -56, 386], [0.390, 44, 372],
      [0.381, -62, 366], [0.373, 18, 358], [0.365, -44, 364], [0.357, 58, 350],
    ];
    game.karts.forEach((kart, i) => {
      place(kart, spots[i][0], spots[i][1], spots[i][2]);
      kart.progress += SAMPLES; // whole pack on lap 2 of 3
      kart.lap = 2;
    });
    game.player.bestLap = 17.24;
    game.player.item = "coconut";
    game.player.boost = 0.7;
    game.player.driftDir = 1;
    game.player.driftCharge = 0.92;
    game.karts[1].item = "shield"; game.karts[1].shield = 5;
    game.karts[3].item = "chili";
    game.showBanner("LAP 2/3", 1.9);
    for (let i = 0; i < 26; i++) {
      const back = i * 9;
      game.skidMarks.push({
        x1: game.player.x - Math.cos(game.player.angle) * back,
        y1: game.player.y - Math.sin(game.player.angle) * back + i * 1.6,
        x2: game.player.x - Math.cos(game.player.angle) * (back + 9),
        y2: game.player.y - Math.sin(game.player.angle) * (back + 9) + (i + 1) * 1.6,
        life: 2.6,
      });
      game.particles.push({
        x: game.player.x - Math.cos(game.player.angle) * (26 + i * 5),
        y: game.player.y - Math.sin(game.player.angle) * (26 + i * 5) + (i % 5) * 3,
        vx: 0, vy: -18, r: 5 + (i % 4) * 2,
        color: i % 3 ? "#e8e8f0" : "#7fd8ff", life: 0.5, maxLife: 0.5,
      });
    }
  } else if (name === "items") {
    game.phase = "race";
    game.raceTime = 49.61;
    const spots = [
      [0.600, -18, 404], [0.618, 42, 388], [0.588, -52, 380], [0.578, 56, 374],
      [0.568, -64, 366], [0.558, 10, 372], [0.548, 20, 358], [0.538, -30, 360],
    ];
    game.karts.forEach((kart, i) => {
      place(kart, spots[i][0], spots[i][1], spots[i][2]);
      kart.progress += SAMPLES * 2; // final lap for the whole pack
      kart.lap = 3;
    });
    game.player.bestLap = 16.93;
    game.player.item = "star";
    game.player.shield = 6;
    game.karts[2].spin = 0.8;
    game.karts[4].item = "slick";
    const ahead = pointAt(game.line, 0.610, -6);
    game.projectiles.push(new Projectile(game.karts[1], ahead.x, ahead.y, ahead.angle));
    const behind = pointAt(game.line, 0.590, 30);
    game.slicks.push(new Slick(game.karts[4], behind.x, behind.y));
    game.showBanner("FINAL LAP!", 1.9);
  } else if (name === "finish") {
    game.phase = "results";
    game.raceTime = 51.84;
    const spots = [
      [0.012, -20, 396], [0.004, 38, 384], [0.998, -58, 378], [0.99, 12, 370],
      [0.982, -40, 364], [0.975, 56, 358], [0.968, -8, 352], [0.96, 30, 346],
    ];
    game.karts.forEach((kart, i) => {
      place(kart, spots[i][0], spots[i][1], spots[i][2]);
      kart.progress += SAMPLES * 3 - Math.round((1 - spots[i][0]) * SAMPLES);
      kart.lap = 3;
      kart.finished = i < 3;
      kart.finishTime = i < 3 ? 51.84 + i * 0.87 : null;
    });
    game.player.bestLap = 16.62;
    game.player.finishTime = 51.84;
  }
  game.updateStandings();
  game.snapCamera = true;
  // Settle the camera on the staged scene, then draw once, frozen.
  renderer.camX = game.player.x + game.player.vx * 0.38;
  renderer.camY = game.player.y + game.player.vy * 0.38;
  game.draw();
}

const shot = new URLSearchParams(location.search).get("shot");
if (shot) {
  stageShot(shot);
} else {
  let last = performance.now();
  const frame = (now) => {
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    if (game.bannerTime > 0) game.bannerTime -= dt;
    game.handleUi(input.consume());
    if (game.phase !== "paused") game.step(dt);
    game.draw();
    const p = game.player;
    audio.update(dt, Math.min(1, p.speed / 545), p.driftDir !== 0,
      game.phase === "race" || game.phase === "countdown");
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
}

// Page buttons mirror the keyboard controls.
const muteBtn = document.getElementById("btn-mute");
function toggleMute() {
  audio.unlock();
  audio.setMuted(!audio.muted);
  muteBtn.textContent = audio.muted ? "Sound: off" : "Sound: on";
}
muteBtn.addEventListener("click", toggleMute);
document.getElementById("btn-pause").addEventListener("click", () => {
  if (game.phase === "race") game.phase = "paused";
  else if (game.phase === "paused") game.phase = "race";
});
document.getElementById("btn-restart").addEventListener("click", () => {
  audio.unlock();
  if (game.phase !== "menu") game.startRace();
});
canvas.addEventListener("mousedown", () => audio.unlock());
