// Canvas rendering: sunset island world, ribbon track with kerbs,
// scenery, karts with drivers, particles, HUD, menu and results.
// Everything is drawn with paths — no image assets, no network.

import { TRACK_WIDTH, SAMPLES } from "./tracks.js";
import { ITEMS } from "./items.js";

export const VIEW_W = 1280;
export const VIEW_H = 720;

export function formatTime(sec) {
  if (sec === null || sec === undefined) return "--:--.--";
  const m = Math.floor(sec / 60), s = sec - m * 60;
  return `${m}:${s.toFixed(2).padStart(5, "0")}`;
}

// Hand-drawn item icons (no emoji font needed, reads at any size).
export function drawItemIcon(ctx, item, x, y, r) {
  ctx.save(); ctx.translate(x, y);
  if (item === "chili") {
    ctx.fillStyle = "#e63946";
    ctx.beginPath();
    ctx.moveTo(-r * 0.7, -r * 0.5);
    ctx.quadraticCurveTo(r * 0.9, -r * 0.9, r * 0.55, r * 0.75);
    ctx.quadraticCurveTo(r * 0.1, r * 0.2, -r * 0.45, r * 0.35);
    ctx.quadraticCurveTo(-r * 0.95, r * 0.1, -r * 0.7, -r * 0.5);
    ctx.fill();
    ctx.strokeStyle = "#2e9e4f"; ctx.lineWidth = r * 0.22; ctx.lineCap = "round";
    ctx.beginPath(); ctx.moveTo(-r * 0.7, -r * 0.5);
    ctx.quadraticCurveTo(-r * 0.95, -r * 0.95, -r * 0.35, -r * 0.95); ctx.stroke();
  } else if (item === "coconut") {
    ctx.fillStyle = "#7a4a21";
    ctx.beginPath(); ctx.arc(0, 0, r * 0.92, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = "#fff6e8";
    ctx.beginPath(); ctx.arc(0, -r * 0.18, r * 0.62, Math.PI, Math.PI * 2); ctx.fill();
    ctx.fillStyle = "#4a2c10";
    for (const [dx, dy] of [[-0.3, 0.25], [0.05, 0.42], [0.38, 0.22]]) {
      ctx.beginPath(); ctx.arc(dx * r, dy * r, r * 0.13, 0, Math.PI * 2); ctx.fill();
    }
  } else if (item === "slick") {
    ctx.fillStyle = "#ff9f43";
    ctx.beginPath(); ctx.ellipse(0, 0, r, r * 0.68, 0.4, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = "#ffdca0";
    ctx.beginPath(); ctx.ellipse(-r * 0.3, -r * 0.25, r * 0.45, r * 0.26, 0.4, 0, Math.PI * 2); ctx.fill();
  } else if (item === "shield") {
    ctx.fillStyle = "rgba(140,230,255,0.35)";
    ctx.strokeStyle = "#8ce6ff"; ctx.lineWidth = r * 0.16;
    ctx.beginPath(); ctx.arc(0, 0, r * 0.9, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.fillStyle = "rgba(255,255,255,0.85)";
    ctx.beginPath(); ctx.arc(-r * 0.35, -r * 0.4, r * 0.2, 0, Math.PI * 2); ctx.fill();
  } else if (item === "star") {
    ctx.fillStyle = "#ffd166";
    ctx.strokeStyle = "#e09f00"; ctx.lineWidth = r * 0.1;
    ctx.beginPath();
    for (let i = 0; i < 10; i++) {
      const a = -Math.PI / 2 + i * Math.PI / 5;
      const rad = i % 2 === 0 ? r : r * 0.45;
      const px = Math.cos(a) * rad, py = Math.sin(a) * rad;
      if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
    }
    ctx.closePath(); ctx.fill(); ctx.stroke();
  }
  ctx.restore();
}

function roundRect(ctx, x, y, w, h, r) {
  r = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

export class Renderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext("2d");
    this.camX = 0; this.camY = 0;
    this.time = 0;
  }

  // ---- world -------------------------------------------------------

  drawWorld(game) {
    const { ctx } = this, theme = game.track.theme, line = game.line;
    const player = game.player;
    const lookX = player.x + player.vx * 0.38, lookY = player.y + player.vy * 0.38;
    this.camX += (lookX - this.camX) * 0.12;
    this.camY += (lookY - this.camY) * 0.12;
    if (game.snapCamera) { this.camX = lookX; this.camY = lookY; game.snapCamera = false; }

    ctx.save();
    ctx.translate(VIEW_W / 2 - this.camX, VIEW_H / 2 - this.camY);

    // Island ground with mow stripes and a sandy shore ring.
    ctx.fillStyle = theme.water;
    ctx.fillRect(this.camX - VIEW_W / 2 - 60, this.camY - VIEW_H / 2 - 60, VIEW_W + 120, VIEW_H + 120);
    ctx.fillStyle = theme.sand;
    roundRect(ctx, -60, -60, 2920, 2120, 260); ctx.fill();
    ctx.fillStyle = theme.ground;
    roundRect(ctx, 30, 30, 2740, 1940, 220); ctx.fill();
    ctx.save();
    roundRect(ctx, 30, 30, 2740, 1940, 220); ctx.clip();
    ctx.fillStyle = theme.groundAlt;
    for (let x = -400; x < 3200; x += 260) {
      ctx.save(); ctx.translate(x, 0); ctx.rotate(0.5);
      ctx.fillRect(0, -800, 130, 3400); ctx.restore();
    }
    ctx.restore();

    this.drawShortcut(game);
    this.drawRoad(game);
    this.drawStartLine(game);
    this.drawBoostPads(game);
    for (const item of game.scenery) this.drawSceneryItem(item, theme);
    this.drawGrandstand(game);
    for (const row of game.itemRows) for (const b of row.boxes) this.drawItemBox(b);
    for (const s of game.slicks) this.drawSlick(s);
    for (const p of game.projectiles) this.drawCoconut(p);
    this.drawSkidMarks(game);
    const sorted = [...game.karts].sort((a, b) => a.y - b.y);
    for (const kart of sorted) this.drawKart(kart, game);
    this.drawParticles(game);
    ctx.restore();
  }

  ribbonPath(line, halfWidth, offset = 0) {
    const { ctx } = this;
    ctx.beginPath();
    for (let i = 0; i <= SAMPLES; i += 3) {
      const p = line[i % SAMPLES];
      const x = p.x + p.nx * (halfWidth + offset), y = p.y + p.ny * (halfWidth + offset);
      if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    }
    ctx.closePath();
  }

  drawRoad(game) {
    const { ctx } = this, theme = game.track.theme, line = game.line;
    // Kerbs: alternating red/white blocks along both edges.
    for (const side of [-1, 1]) {
      for (let i = 0; i < SAMPLES; i += 6) {
        const p = line[i], q = line[(i + 6) % SAMPLES];
        ctx.fillStyle = (i / 6) % 2 === 0 ? "#e63946" : "#f8f4ec";
        ctx.beginPath();
        const w0 = TRACK_WIDTH / 2, w1 = TRACK_WIDTH / 2 + 17;
        ctx.moveTo(p.x + p.nx * w0 * side, p.y + p.ny * w0 * side);
        ctx.lineTo(q.x + q.nx * w0 * side, q.y + q.ny * w0 * side);
        ctx.lineTo(q.x + q.nx * w1 * side, q.y + q.ny * w1 * side);
        ctx.lineTo(p.x + p.nx * w1 * side, p.y + p.ny * w1 * side);
        ctx.closePath(); ctx.fill();
      }
    }
    // Asphalt ribbon: stroke the centreline at full track width.
    ctx.lineJoin = "round";
    ctx.strokeStyle = theme.road;
    ctx.lineWidth = TRACK_WIDTH;
    ctx.beginPath();
    for (let i = 0; i <= SAMPLES; i += 3) {
      const p = line[i % SAMPLES];
      if (i === 0) ctx.moveTo(p.x, p.y); else ctx.lineTo(p.x, p.y);
    }
    ctx.closePath(); ctx.stroke();
    for (const side of [-1, 1]) {
      ctx.beginPath();
      for (let i = 0; i <= SAMPLES; i += 3) {
        const p = line[i % SAMPLES];
        const x = p.x + p.nx * (TRACK_WIDTH / 2 - 7) * side;
        const y = p.y + p.ny * (TRACK_WIDTH / 2 - 7) * side;
        if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
      }
      ctx.closePath();
      ctx.strokeStyle = theme.roadEdge; ctx.lineWidth = 5; ctx.stroke();
    }
    ctx.strokeStyle = "rgba(255,255,255,0.55)";
    ctx.lineWidth = 6;
    ctx.setLineDash([34, 40]);
    ctx.beginPath();
    for (let i = 0; i <= SAMPLES; i += 3) {
      const p = line[i % SAMPLES];
      if (i === 0) ctx.moveTo(p.x, p.y); else ctx.lineTo(p.x, p.y);
    }
    ctx.closePath(); ctx.stroke();
    ctx.setLineDash([]);
  }

  drawShortcut(game) {
    const { ctx } = this, cut = game.shortcutSegment();
    ctx.lineCap = "round";
    ctx.strokeStyle = "#c9a05e"; ctx.lineWidth = 150;
    ctx.beginPath(); ctx.moveTo(cut.ax, cut.ay); ctx.lineTo(cut.bx, cut.by); ctx.stroke();
    ctx.strokeStyle = "#b78d4a"; ctx.lineWidth = 118;
    ctx.beginPath(); ctx.moveTo(cut.ax, cut.ay); ctx.lineTo(cut.bx, cut.by); ctx.stroke();
    ctx.strokeStyle = "rgba(90,60,25,0.5)"; ctx.lineWidth = 7;
    ctx.setLineDash([26, 30]);
    ctx.beginPath(); ctx.moveTo(cut.ax, cut.ay); ctx.lineTo(cut.bx, cut.by); ctx.stroke();
    ctx.setLineDash([]);
    // Wooden sign at the shortcut mouth.
    const mx = cut.ax + (cut.bx - cut.ax) * 0.12, my = cut.ay + (cut.by - cut.ay) * 0.12;
    ctx.save(); ctx.translate(mx, my); ctx.rotate(-0.08);
    ctx.fillStyle = "#7a4a21"; ctx.fillRect(-4, 0, 8, 44);
    ctx.fillStyle = "#a9713a"; roundRect(ctx, -78, -34, 156, 38, 8); ctx.fill();
    ctx.fillStyle = "#fff3d6";
    ctx.font = "900 21px 'Trebuchet MS', sans-serif";
    ctx.textAlign = "center"; ctx.textBaseline = "middle";
    ctx.fillText("SHORTCUT >>", 0, -14);
    ctx.restore();
  }

  drawStartLine(game) {
    const { ctx } = this, p = game.line[0];
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.rotate(Math.atan2(p.ty, p.tx));
    const half = TRACK_WIDTH / 2, cell = 24.5;
    for (let r = 0; r < 2; r++) {
      for (let c = 0; c < 8; c++) {
        ctx.fillStyle = (r + c) % 2 === 0 ? "#14141c" : "#ffffff";
        ctx.fillRect(-cell + r * cell, -half + c * cell, cell, cell);
      }
    }
    // Start gantry spanning the track, banner readable from the grid.
    ctx.fillStyle = "#2b2b3a";
    ctx.fillRect(-9, -half - 54, 18, 54);
    ctx.fillRect(-9, half, 18, 54);
    const grad = ctx.createLinearGradient(-30, 0, 30, 0);
    grad.addColorStop(0, "#ff9e47"); grad.addColorStop(1, "#ff5d47");
    ctx.fillStyle = grad;
    roundRect(ctx, -30, -half - 54, 60, TRACK_WIDTH + 108, 14); ctx.fill();
    ctx.strokeStyle = "#ffffff"; ctx.lineWidth = 3;
    roundRect(ctx, -30, -half - 54, 60, TRACK_WIDTH + 108, 14); ctx.stroke();
    ctx.save();
    ctx.rotate(Math.PI / 2);
    ctx.fillStyle = "#ffffff";
    ctx.font = "900 30px 'Trebuchet MS', sans-serif";
    ctx.textAlign = "center"; ctx.textBaseline = "middle";
    ctx.fillText("START - FINISH", 0, 2);
    ctx.restore();
    ctx.restore();
  }

  drawBoostPads(game) {
    const { ctx } = this;
    for (const pad of game.boostPads) {
      ctx.save();
      ctx.translate(pad.x, pad.y);
      ctx.rotate(pad.angle);
      const pulse = 0.75 + Math.sin(this.time * 6) * 0.25;
      ctx.fillStyle = `rgba(0, 200, 255, ${0.55 * pulse})`;
      roundRect(ctx, -34, -52, 68, 104, 12); ctx.fill();
      ctx.strokeStyle = "#bdf3ff"; ctx.lineWidth = 4;
      for (const off of [-22, 4]) {
        ctx.beginPath();
        ctx.moveTo(off - 12, -34); ctx.lineTo(off + 14, 0); ctx.lineTo(off - 12, 34);
        ctx.stroke();
      }
      ctx.restore();
    }
  }

  drawSceneryItem(item, theme) {
    const { ctx } = this;
    ctx.save(); ctx.translate(item.x, item.y);
    ctx.fillStyle = "rgba(0,0,0,0.18)";
    ctx.beginPath(); ctx.ellipse(6, item.r * 0.55, item.r * 0.9, item.r * 0.32, 0, 0, Math.PI * 2); ctx.fill();
    if (item.kind === "palm") {
      ctx.strokeStyle = theme.trunk; ctx.lineWidth = 7; ctx.lineCap = "round";
      ctx.beginPath(); ctx.moveTo(0, 14); ctx.quadraticCurveTo(8, -14, 16, -34); ctx.stroke();
      ctx.strokeStyle = theme.tree; ctx.lineWidth = 6;
      for (let i = 0; i < 7; i++) {
        const a = (i / 7) * Math.PI * 2 + item.hue;
        ctx.beginPath(); ctx.moveTo(16, -34);
        ctx.quadraticCurveTo(16 + Math.cos(a) * 30, -34 + Math.sin(a) * 18 - 10,
          16 + Math.cos(a) * 48, -34 + Math.sin(a) * 30 + 8);
        ctx.stroke();
      }
      ctx.fillStyle = "#6e4a2f";
      ctx.beginPath(); ctx.arc(12, -30, 6, 0, Math.PI * 2); ctx.arc(21, -29, 6, 0, Math.PI * 2); ctx.fill();
    } else if (item.kind === "tree") {
      ctx.fillStyle = theme.trunk; ctx.fillRect(-4, 0, 8, 20);
      ctx.fillStyle = theme.tree;
      for (const [dx, dy, r] of [[0, -22, item.r], [-item.r * 0.6, -8, item.r * 0.7], [item.r * 0.6, -8, item.r * 0.7]]) {
        ctx.beginPath(); ctx.arc(dx, dy, r, 0, Math.PI * 2); ctx.fill();
      }
      ctx.fillStyle = "rgba(255,255,255,0.16)";
      ctx.beginPath(); ctx.arc(-item.r * 0.3, -item.r - 8, item.r * 0.45, 0, Math.PI * 2); ctx.fill();
    } else if (item.kind === "rock") {
      ctx.fillStyle = "#8d8d99";
      ctx.beginPath();
      ctx.moveTo(-item.r, 10); ctx.lineTo(-item.r * 0.4, -item.r * 0.8);
      ctx.lineTo(item.r * 0.5, -item.r * 0.6); ctx.lineTo(item.r, 10);
      ctx.closePath(); ctx.fill();
      ctx.fillStyle = "#a9a9b5";
      ctx.beginPath();
      ctx.moveTo(-item.r * 0.4, -item.r * 0.8); ctx.lineTo(item.r * 0.5, -item.r * 0.6);
      ctx.lineTo(0, 4); ctx.closePath(); ctx.fill();
    } else if (item.kind === "tent") {
      const colors = ["#ff7847", "#4cc9f0", "#ffd166", "#ef476f"];
      ctx.fillStyle = colors[Math.floor(item.hue * 4) % 4];
      ctx.beginPath();
      ctx.moveTo(-item.r * 1.3, 16); ctx.lineTo(0, -item.r * 1.2); ctx.lineTo(item.r * 1.3, 16);
      ctx.closePath(); ctx.fill();
      ctx.fillStyle = "rgba(255,255,255,0.85)";
      ctx.beginPath();
      ctx.moveTo(-item.r * 0.45, 16); ctx.lineTo(0, -item.r * 0.35); ctx.lineTo(item.r * 0.45, 16);
      ctx.closePath(); ctx.fill();
    } else {
      ctx.fillStyle = theme.tree;
      ctx.beginPath(); ctx.arc(0, 0, item.r * 0.6, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = "#ffd166";
      for (let i = 0; i < 5; i++) {
        const a = item.hue * 9 + i * 1.7;
        ctx.beginPath(); ctx.arc(Math.cos(a) * item.r * 0.4, Math.sin(a) * item.r * 0.4, 3.4, 0, Math.PI * 2); ctx.fill();
      }
    }
    ctx.restore();
  }

  drawGrandstand(game) {
    const { ctx } = this, p = game.line[26];
    const gx = p.x + p.nx * (TRACK_WIDTH / 2 + 150), gy = p.y + p.ny * (TRACK_WIDTH / 2 + 150);
    ctx.save(); ctx.translate(gx, gy); ctx.rotate(Math.atan2(p.ty, p.tx) + Math.PI / 2);
    ctx.fillStyle = "rgba(0,0,0,0.2)"; roundRect(ctx, -150, -34, 310, 96, 14); ctx.fill();
    ctx.fillStyle = "#5b4a8a"; roundRect(ctx, -156, -44, 312, 96, 14); ctx.fill();
    const crowd = ["#ffd166", "#ef476f", "#4cc9f0", "#ffffff", "#06d6a0", "#ff9e47"];
    let seed = 99;
    const rand = () => { seed = (seed * 1664525 + 1013904223) % 4294967296; return seed / 4294967296; };
    for (let row = 0; row < 4; row++) {
      for (let i = 0; i < 26; i++) {
        ctx.fillStyle = crowd[Math.floor(rand() * crowd.length)];
        ctx.beginPath();
        ctx.arc(-140 + i * 11 + rand() * 4, -30 + row * 19, 4.6, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.fillStyle = "#ffb347"; roundRect(ctx, -166, -66, 332, 26, 10); ctx.fill();
    ctx.fillStyle = "#4a2400";
    ctx.font = "900 17px 'Trebuchet MS', sans-serif";
    ctx.textAlign = "center"; ctx.textBaseline = "middle";
    ctx.fillText("MANGO DRIFT GP - GRANDSTAND", 0, -52);
    ctx.restore();
  }

  drawItemBox(box) {
    const { ctx } = this;
    if (box.taken > 0) return;
    const bob = Math.sin(this.time * 3.4 + box.x * 0.05) * 4;
    ctx.save(); ctx.translate(box.x, box.y + bob);
    ctx.fillStyle = "rgba(255, 209, 102, 0.35)";
    ctx.beginPath(); ctx.arc(0, 0, 30 + Math.sin(this.time * 5) * 4, 0, Math.PI * 2); ctx.fill();
    ctx.rotate(Math.sin(this.time * 2.2 + box.y * 0.04) * 0.18);
    const grad = ctx.createLinearGradient(-19, -19, 19, 19);
    grad.addColorStop(0, "#ffe29a"); grad.addColorStop(0.5, "#ffb347"); grad.addColorStop(1, "#ff7847");
    ctx.fillStyle = grad;
    roundRect(ctx, -19, -19, 38, 38, 9); ctx.fill();
    ctx.strokeStyle = "#ffffff"; ctx.lineWidth = 3;
    roundRect(ctx, -19, -19, 38, 38, 9); ctx.stroke();
    ctx.fillStyle = "#7a3200";
    ctx.font = "900 27px 'Trebuchet MS', sans-serif";
    ctx.textAlign = "center"; ctx.textBaseline = "middle";
    ctx.fillText("?", 0, 2);
    ctx.restore();
  }

  drawSlick(slick) {
    const { ctx } = this;
    ctx.save(); ctx.translate(slick.x, slick.y);
    ctx.fillStyle = "rgba(255, 159, 67, 0.85)";
    ctx.beginPath(); ctx.ellipse(0, 0, 27, 19, 0.4, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = "rgba(255, 220, 160, 0.9)";
    ctx.beginPath(); ctx.ellipse(-7, -5, 12, 7, 0.4, 0, Math.PI * 2); ctx.fill();
    drawItemIcon(ctx, "slick", 0, 0, 13);
    ctx.restore();
  }

  drawCoconut(proj) {
    const { ctx } = this;
    ctx.save(); ctx.translate(proj.x, proj.y);
    ctx.fillStyle = "rgba(0,0,0,0.25)";
    ctx.beginPath(); ctx.ellipse(3, 12, 15, 6, 0, 0, Math.PI * 2); ctx.fill();
    ctx.rotate(proj.spin);
    drawItemIcon(ctx, "coconut", 0, 0, 19);
    ctx.restore();
  }

  drawSkidMarks(game) {
    const { ctx } = this;
    ctx.strokeStyle = "rgba(20,20,28,0.4)";
    ctx.lineWidth = 6; ctx.lineCap = "round";
    for (const mark of game.skidMarks) {
      ctx.globalAlpha = Math.min(0.55, mark.life / 2.4);
      ctx.beginPath(); ctx.moveTo(mark.x1, mark.y1); ctx.lineTo(mark.x2, mark.y2); ctx.stroke();
    }
    ctx.globalAlpha = 1;
  }

  drawKart(kart, game) {
    const { ctx } = this;
    ctx.save(); ctx.translate(kart.x, kart.y);

    // Name tag + position marker (player gets a bouncing arrow).
    ctx.font = "800 14px 'Trebuchet MS', sans-serif";
    ctx.textAlign = "center"; ctx.textBaseline = "middle";
    const label = `${kart.position} · ${kart.name}`;
    const w = ctx.measureText(label).width + 16;
    ctx.fillStyle = kart.isPlayer ? "rgba(255,140,40,0.92)" : "rgba(16,16,30,0.62)";
    roundRect(ctx, -w / 2, -62, w, 21, 10); ctx.fill();
    ctx.fillStyle = "#ffffff";
    ctx.fillText(label, 0, -51);
    if (kart.isPlayer) {
      const bob = Math.sin(this.time * 6) * 4;
      ctx.fillStyle = "#ffb347";
      ctx.beginPath();
      ctx.moveTo(-10, -44 + bob); ctx.lineTo(10, -44 + bob); ctx.lineTo(0, -32 + bob);
      ctx.closePath(); ctx.fill();
    }

    ctx.rotate(kart.angle);
    // Shadow, boost flames, wheels, body, driver.
    ctx.fillStyle = "rgba(0,0,0,0.28)";
    ctx.beginPath(); ctx.ellipse(3, 7, 30, 17, 0, 0, Math.PI * 2); ctx.fill();
    if (kart.boost > 0 || kart.star > 0) {
      const flame = 26 + Math.sin(this.time * 42 + kart.index) * 9;
      const grad = ctx.createLinearGradient(-24, 0, -24 - flame - 22, 0);
      grad.addColorStop(0, "#fff3b0"); grad.addColorStop(0.45, "#ff9e47"); grad.addColorStop(1, "rgba(255,60,40,0)");
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.moveTo(-23, -8); ctx.lineTo(-24 - flame - 24, 0); ctx.lineTo(-23, 8);
      ctx.closePath(); ctx.fill();
    }
    ctx.fillStyle = "#1b1b24";
    for (const [wx, wy] of [[15, -17], [15, 17], [-16, -18], [-16, 18]]) {
      roundRect(ctx, wx - 8, wy - 6, 16, 12, 4); ctx.fill();
      ctx.fillStyle = "#cfd2dc";
      ctx.beginPath(); ctx.arc(wx, wy, 3.6, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = "#1b1b24";
    }
    const body = ctx.createLinearGradient(-26, -16, 28, 16);
    body.addColorStop(0, kart.color); body.addColorStop(1, kart.dark);
    ctx.fillStyle = body;
    ctx.beginPath();
    ctx.moveTo(30, 0);
    ctx.quadraticCurveTo(28, -14, 12, -16);
    ctx.lineTo(-18, -17);
    ctx.quadraticCurveTo(-28, -16, -28, 0);
    ctx.quadraticCurveTo(-28, 16, -18, 17);
    ctx.lineTo(12, 16);
    ctx.quadraticCurveTo(28, 14, 30, 0);
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle = "rgba(255,255,255,0.75)"; ctx.lineWidth = 2.4; ctx.stroke();
    // Nose stripe, seat, steering wheel, rear wing.
    ctx.fillStyle = "rgba(255,255,255,0.9)";
    ctx.beginPath();
    ctx.moveTo(29, 0); ctx.lineTo(10, -5); ctx.lineTo(10, 5); ctx.closePath(); ctx.fill();
    ctx.fillStyle = "#23232f";
    roundRect(ctx, -20, -11, 22, 22, 7); ctx.fill();
    ctx.strokeStyle = "#101018"; ctx.lineWidth = 3.4;
    ctx.beginPath(); ctx.arc(7, 0, 7.5, 0, Math.PI * 2); ctx.stroke();
    ctx.fillStyle = kart.dark;
    roundRect(ctx, -33, -19, 9, 38, 4); ctx.fill();
    ctx.fillStyle = "#ffffff";
    ctx.font = "900 13px 'Trebuchet MS', sans-serif";
    ctx.save(); ctx.translate(-28.5, 0); ctx.rotate(Math.PI / 2);
    ctx.fillText(String(kart.index + 1), 0, 1);
    ctx.restore();
    // Driver: suit, arms, helmet with visor.
    ctx.fillStyle = kart.dark;
    ctx.beginPath(); ctx.ellipse(-6, 0, 11, 10, 0, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = kart.color; ctx.lineWidth = 6; ctx.lineCap = "round";
    ctx.beginPath(); ctx.moveTo(-4, -8); ctx.lineTo(6, -6); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(-4, 8); ctx.lineTo(6, 6); ctx.stroke();
    ctx.fillStyle = kart.helmet;
    ctx.beginPath(); ctx.arc(-7, 0, 10.5, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = "#16324f";
    ctx.beginPath(); ctx.ellipse(-1.5, 0, 5.5, 7.6, 0, -Math.PI / 2, Math.PI / 2); ctx.fill();
    ctx.fillStyle = "rgba(255,255,255,0.55)";
    ctx.beginPath(); ctx.arc(-11, -4, 3.4, 0, Math.PI * 2); ctx.fill();

    if (kart.shield > 0) {
      ctx.strokeStyle = "rgba(140,230,255,0.95)"; ctx.lineWidth = 3.4;
      ctx.fillStyle = "rgba(140,230,255,0.16)";
      ctx.beginPath(); ctx.arc(0, 0, 40 + Math.sin(this.time * 5) * 2.5, 0, Math.PI * 2);
      ctx.fill(); ctx.stroke();
    }
    if (kart.spin > 0) {
      drawItemIcon(ctx, "star", -16, -36, 9);
      drawItemIcon(ctx, "star", 14, -42, 11);
    }
    if (kart.star > 0) {
      for (let i = 0; i < 3; i++) {
        const a = this.time * 7 + i * 2.1;
        drawItemIcon(ctx, "star", Math.cos(a) * 38, Math.sin(a) * 30, 11);
      }
    }
    ctx.restore();
  }

  drawParticles(game) {
    const { ctx } = this;
    for (const p of game.particles) {
      ctx.globalAlpha = Math.max(0, Math.min(1, p.life / p.maxLife));
      ctx.fillStyle = p.color;
      ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2); ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  // ---- HUD ---------------------------------------------------------

  panel(x, y, w, h, alpha = 0.66) {
    const { ctx } = this;
    ctx.fillStyle = `rgba(14, 14, 30, ${alpha})`;
    roundRect(ctx, x, y, w, h, 16); ctx.fill();
    ctx.strokeStyle = "rgba(255, 183, 71, 0.55)"; ctx.lineWidth = 2;
    roundRect(ctx, x, y, w, h, 16); ctx.stroke();
  }

  drawHud(game) {
    const { ctx } = this, player = game.player;
    ctx.textBaseline = "middle";

    // Position + lap, top-left.
    this.panel(18, 16, 238, 104);
    ctx.textAlign = "left";
    ctx.fillStyle = "#ffb347";
    ctx.font = "900 54px 'Trebuchet MS', sans-serif";
    ctx.fillText(`${player.position}`, 36, 58);
    ctx.font = "900 26px 'Trebuchet MS', sans-serif";
    ctx.fillText(`/ 8`, 92, 66);
    ctx.fillStyle = "#ffffff";
    ctx.font = "900 27px 'Trebuchet MS', sans-serif";
    ctx.fillText(`LAP ${player.lap}/${game.track.laps}`, 138, 44);
    ctx.font = "700 17px 'Trebuchet MS', sans-serif";
    ctx.fillStyle = "#ffe3b3";
    ctx.fillText(formatTime(game.raceTime), 138, 76);
    ctx.fillText(`best ${formatTime(player.bestLap)}`, 138, 99);

    // Standings tower, left edge.
    this.panel(18, 132, 172, 8 * 27 + 16, 0.82);
    ctx.font = "800 16px 'Trebuchet MS', sans-serif";
    game.standings.forEach((kart, i) => {
      const y = 152 + i * 27;
      if (kart.isPlayer) {
        ctx.fillStyle = "rgba(255,140,40,0.85)";
        roundRect(ctx, 26, y - 12, 156, 24, 8); ctx.fill();
      }
      ctx.fillStyle = kart.color;
      ctx.beginPath(); ctx.arc(44, y, 8, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = "#ffffff";
      ctx.textAlign = "left";
      ctx.fillText(`${i + 1}. ${kart.name}`, 60, y + 1);
      if (kart.item) drawItemIcon(ctx, kart.item, 170, y, 10);
    });

    // Item slot, top-right.
    this.panel(VIEW_W - 252, 16, 234, 104);
    ctx.textAlign = "center";
    ctx.fillStyle = "#ffe3b3";
    ctx.font = "800 15px 'Trebuchet MS', sans-serif";
    ctx.fillText("ITEM  [SPACE]", VIEW_W - 135, 36);
    if (player.roulette > 0) {
      const keys = Object.keys(ITEMS);
      drawItemIcon(ctx, keys[Math.floor(this.time * 14) % keys.length], VIEW_W - 135, 76, 26);
    } else if (player.item) {
      drawItemIcon(ctx, player.item, VIEW_W - 202, 76, 27);
      ctx.textAlign = "left";
      ctx.fillStyle = "#ffffff";
      ctx.font = "900 21px 'Trebuchet MS', sans-serif";
      ctx.fillText(ITEMS[player.item].name, VIEW_W - 164, 64);
      ctx.font = "700 14px 'Trebuchet MS', sans-serif";
      ctx.fillStyle = "#ffe3b3";
      ctx.fillText(ITEMS[player.item].blurb, VIEW_W - 164, 88);
    } else {
      ctx.fillStyle = "#ffb347";
      ctx.font = "900 44px 'Trebuchet MS', sans-serif";
      ctx.fillText("?", VIEW_W - 202, 76);
      ctx.textAlign = "left";
      ctx.fillStyle = "#ffffff";
      ctx.font = "800 18px 'Trebuchet MS', sans-serif";
      ctx.fillText("Grab a ? box!", VIEW_W - 164, 74);
    }

    // Speedometer + drift charge, bottom-right.
    const kmh = Math.round(Math.abs(player.forwardSpeed) * 0.42);
    this.panel(VIEW_W - 252, VIEW_H - 118, 234, 100);
    ctx.textAlign = "right";
    ctx.fillStyle = "#ffffff";
    ctx.font = "900 52px 'Trebuchet MS', sans-serif";
    ctx.fillText(String(kmh), VIEW_W - 92, VIEW_H - 66);
    ctx.font = "800 18px 'Trebuchet MS', sans-serif";
    ctx.fillStyle = "#ffe3b3";
    ctx.fillText("km/h", VIEW_W - 36, VIEW_H - 54);
    ctx.textAlign = "left";
    ctx.font = "800 14px 'Trebuchet MS', sans-serif";
    ctx.fillText(player.driftDir !== 0 ? "DRIFT CHARGE" : "SHIFT = drift", VIEW_W - 236, VIEW_H - 100);
    ctx.fillStyle = "rgba(255,255,255,0.22)";
    roundRect(ctx, VIEW_W - 236, VIEW_H - 40, 202, 13, 7); ctx.fill();
    const charge = Math.min(1, player.driftCharge / 1.25);
    if (charge > 0) {
      ctx.fillStyle = charge >= 1 ? "#ff5d47" : charge > 0.44 ? "#4cc9f0" : "#ffd166";
      roundRect(ctx, VIEW_W - 236, VIEW_H - 40, 202 * charge, 13, 7); ctx.fill();
    }

    this.drawMinimap(game);

    // Centre banners: countdown, lap calls, wrong way.
    ctx.textAlign = "center";
    if (game.banner && game.bannerTime > 0) {
      const scale = 1 + Math.max(0, game.bannerTime - 1.6) * 0.5;
      ctx.save();
      ctx.translate(VIEW_W / 2, 140); ctx.scale(scale, scale);
      ctx.font = "900 54px 'Trebuchet MS', sans-serif";
      ctx.lineWidth = 10; ctx.strokeStyle = "rgba(40,16,0,0.85)";
      ctx.strokeText(game.banner, 0, 0);
      ctx.fillStyle = "#ffd166";
      ctx.fillText(game.banner, 0, 0);
      ctx.restore();
    }
    if (player.wrongWay && game.phase === "race") {
      ctx.font = "900 34px 'Trebuchet MS', sans-serif";
      ctx.fillStyle = "#ff5d47";
      ctx.fillText("!! WRONG WAY !!", VIEW_W / 2, 268);
    }
    if (game.phase === "paused") {
      ctx.fillStyle = "rgba(10,8,26,0.55)";
      ctx.fillRect(0, 0, VIEW_W, VIEW_H);
      ctx.fillStyle = "#ffffff";
      ctx.font = "900 58px 'Trebuchet MS', sans-serif";
      ctx.fillText("PAUSED", VIEW_W / 2, VIEW_H / 2 - 20);
      ctx.font = "700 22px 'Trebuchet MS', sans-serif";
      ctx.fillText("P resume · R restart · M mute", VIEW_W / 2, VIEW_H / 2 + 34);
    }
  }

  drawMinimap(game) {
    const { ctx } = this, line = game.line;
    const x0 = 18, y0 = VIEW_H - 218, w = 252, h = 200;
    this.panel(x0, y0, w, h, 0.88);
    const sx = (w - 36) / 2800, sy = (h - 40) / 2000;
    const px = (x) => x0 + 18 + x * sx, py = (y) => y0 + 22 + y * sy;
    ctx.strokeStyle = "rgba(255,255,255,0.85)";
    ctx.lineWidth = 7; ctx.lineJoin = "round";
    ctx.beginPath();
    for (let i = 0; i <= SAMPLES; i += 6) {
      const p = line[i % SAMPLES];
      if (i === 0) ctx.moveTo(px(p.x), py(p.y)); else ctx.lineTo(px(p.x), py(p.y));
    }
    ctx.closePath(); ctx.stroke();
    const cut = game.shortcutSegment();
    ctx.strokeStyle = "#ffb347"; ctx.lineWidth = 4; ctx.setLineDash([5, 5]);
    ctx.beginPath(); ctx.moveTo(px(cut.ax), py(cut.ay)); ctx.lineTo(px(cut.bx), py(cut.by)); ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = "#ffffff";
    ctx.font = "800 13px 'Trebuchet MS', sans-serif";
    ctx.textAlign = "left";
    ctx.fillText(game.track.name, x0 + 14, y0 + h - 12);
    for (const kart of game.karts) {
      ctx.fillStyle = kart.color;
      ctx.beginPath();
      ctx.arc(px(kart.x), py(kart.y), kart.isPlayer ? 7 : 5, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = "#ffffff"; ctx.lineWidth = 2; ctx.stroke();
    }
  }

  // ---- menu & results ----------------------------------------------

  drawMenu(game) {
    const { ctx } = this;
    // Sunset backdrop with the track silhouette behind the title.
    const grad = ctx.createLinearGradient(0, 0, 0, VIEW_H);
    grad.addColorStop(0, "#2b1055"); grad.addColorStop(0.55, "#7597de");
    grad.addColorStop(0.8, "#ff9e47"); grad.addColorStop(1, "#ff7847");
    ctx.fillStyle = grad; ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    ctx.fillStyle = "#fff3b0";
    ctx.beginPath(); ctx.arc(1080, 150, 62, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = "rgba(43,16,85,0.85)";
    ctx.beginPath();
    ctx.moveTo(0, 720); ctx.lineTo(0, 560); ctx.quadraticCurveTo(320, 470, 640, 560);
    ctx.quadraticCurveTo(960, 650, 1280, 540); ctx.lineTo(1280, 720);
    ctx.closePath(); ctx.fill();

    ctx.textAlign = "center"; ctx.textBaseline = "middle";
    ctx.font = "900 92px 'Trebuchet MS', sans-serif";
    ctx.lineWidth = 14; ctx.strokeStyle = "rgba(40,10,60,0.9)";
    ctx.strokeText("MANGO DRIFT GP", VIEW_W / 2, 108);
    const title = ctx.createLinearGradient(0, 60, 0, 150);
    title.addColorStop(0, "#ffe29a"); title.addColorStop(1, "#ff7847");
    ctx.fillStyle = title;
    ctx.fillText("MANGO DRIFT GP", VIEW_W / 2, 108);
    ctx.font = "800 25px 'Trebuchet MS', sans-serif";
    ctx.fillStyle = "#ffffff";
    ctx.fillText("8 karts · 3 tracks · drift-boosts · comeback items · hidden shortcuts", VIEW_W / 2, 172);

    game.trackCards.forEach((card, i) => {
      const selected = game.selectedTrack === i;
      ctx.fillStyle = selected ? "rgba(255,183,71,0.96)" : "rgba(16,16,36,0.78)";
      roundRect(ctx, card.x, card.y, card.w, card.h, 20); ctx.fill();
      ctx.strokeStyle = selected ? "#ffffff" : "rgba(255,255,255,0.4)";
      ctx.lineWidth = selected ? 4 : 2;
      roundRect(ctx, card.x, card.y, card.w, card.h, 20); ctx.stroke();
      // Mini track outline on the card.
      const line = card.line;
      ctx.strokeStyle = selected ? "#7a3200" : "#ffd166";
      ctx.lineWidth = 6; ctx.lineJoin = "round";
      ctx.beginPath();
      for (let j = 0; j <= SAMPLES; j += 8) {
        const p = line[j % SAMPLES];
        const x = card.x + 26 + (p.x / 2800) * (card.w - 52);
        const y = card.y + 22 + (p.y / 2000) * 118;
        if (j === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
      }
      ctx.closePath(); ctx.stroke();
      ctx.fillStyle = selected ? "#4a2400" : "#ffffff";
      ctx.font = "900 24px 'Trebuchet MS', sans-serif";
      ctx.fillText(card.track.name, card.x + card.w / 2, card.y + 168);
      ctx.font = "700 15px 'Trebuchet MS', sans-serif";
      ctx.fillText(card.track.sub, card.x + card.w / 2, card.y + 196);
      ctx.font = "800 16px 'Trebuchet MS', sans-serif";
      ctx.fillText(`${card.track.laps} laps · 8 racers`, card.x + card.w / 2, card.y + 222);
    });

    const btn = game.startButton;
    const pulse = 1 + Math.sin(this.time * 4) * 0.02;
    ctx.save();
    ctx.translate(btn.x + btn.w / 2, btn.y + btn.h / 2); ctx.scale(pulse, pulse);
    const bg = ctx.createLinearGradient(0, -btn.h / 2, 0, btn.h / 2);
    bg.addColorStop(0, "#7ee081"); bg.addColorStop(1, "#2fa84f");
    ctx.fillStyle = bg;
    roundRect(ctx, -btn.w / 2, -btn.h / 2, btn.w, btn.h, 999); ctx.fill();
    ctx.strokeStyle = "#ffffff"; ctx.lineWidth = 3;
    roundRect(ctx, -btn.w / 2, -btn.h / 2, btn.w, btn.h, 999); ctx.stroke();
    ctx.fillStyle = "#ffffff";
    ctx.font = "900 32px 'Trebuchet MS', sans-serif";
    ctx.fillText("START RACE >>", 0, 2);
    ctx.restore();

    ctx.font = "700 18px 'Trebuchet MS', sans-serif";
    ctx.fillStyle = "rgba(255,255,255,0.92)";
    ctx.fillText("↑↓←→ / WASD drive · SHIFT drift (release for boost) · SPACE item · hold mouse to steer · M mute", VIEW_W / 2, 668);
    ctx.font = "700 16px 'Trebuchet MS', sans-serif";
    ctx.fillText("Turbo Chili - Coconut - Papaya Slick - Bubble Shield - Starfruit: last place draws the best items!", VIEW_W / 2, 696);
  }

  drawResults(game) {
    const { ctx } = this, player = game.player;
    ctx.fillStyle = "rgba(12, 8, 30, 0.62)";
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    const won = player.position === 1;
    ctx.textAlign = "center"; ctx.textBaseline = "middle";
    ctx.font = "900 76px 'Trebuchet MS', sans-serif";
    ctx.lineWidth = 12; ctx.strokeStyle = "rgba(40,16,0,0.9)";
    const headline = won ? "YOU WIN!" : `FINISHED ${player.position}${["st", "nd", "rd"][player.position - 1] || "th"}`;
    ctx.strokeText(headline, VIEW_W / 2, 92);
    ctx.fillStyle = won ? "#ffd166" : "#ffffff";
    ctx.fillText(headline, VIEW_W / 2, 92);
    ctx.font = "800 23px 'Trebuchet MS', sans-serif";
    ctx.fillStyle = "#ffe3b3";
    ctx.fillText(`${game.track.name} · your time ${formatTime(player.finishTime)} · best lap ${formatTime(player.bestLap)}`, VIEW_W / 2, 148);

    // Podium for the top three.
    const heights = [118, 84, 62], order = [1, 0, 2];
    order.forEach((place, slot) => {
      const kart = game.standings[place];
      if (!kart) return;
      const x = VIEW_W / 2 + (slot - 1) * 190, base = 470, h = heights[place];
      ctx.fillStyle = ["#ffd166", "#cfd2dc", "#e0a370"][place];
      roundRect(ctx, x - 78, base - h, 156, h, 10); ctx.fill();
      ctx.fillStyle = "#4a3200";
      ctx.font = "900 40px 'Trebuchet MS', sans-serif";
      ctx.fillText(String(place + 1), x, base - h / 2);
      ctx.save();
      ctx.translate(x, base - h - 46);
      ctx.scale(1.25, 1.25);
      const ghost = { ...kart, x: 0, y: 0, angle: -0.35, position: place + 1, spin: 0, shield: 0, star: 0, boost: 0 };
      this.drawKart(ghost, game);
      ctx.restore();
    });

    // Full classification table.
    this.panel(VIEW_W / 2 - 330, 492, 660, 168, 0.78);
    ctx.font = "800 18px 'Trebuchet MS', sans-serif";
    game.standings.forEach((kart, i) => {
      const col = i < 4 ? 0 : 1, row = i % 4;
      const x = VIEW_W / 2 - 300 + col * 340, y = 522 + row * 36;
      ctx.textAlign = "left";
      ctx.fillStyle = kart.isPlayer ? "#ffb347" : "#ffffff";
      const gap = kart.finishTime !== null && game.standings[0].finishTime !== null
        ? (i === 0 ? formatTime(kart.finishTime) : `+${(kart.finishTime - game.standings[0].finishTime).toFixed(2)}`)
        : "racing…";
      ctx.fillText(`${i + 1}. ${kart.name}   ${gap}`, x, y);
    });
    ctx.textAlign = "center";
    ctx.font = "800 20px 'Trebuchet MS', sans-serif";
    ctx.fillStyle = "#ffffff";
    ctx.fillText("Press R or click START RACE to run it again · ESC for track select", VIEW_W / 2, 692);
  }
}
