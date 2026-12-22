// Keyboard + mouse input. Arrows/WASD drive, SHIFT drifts, SPACE (or
// right-click) fires the held item, holding the left mouse button
// steers the kart toward the pointer for mouse-only drivers.

export class Input {
  constructor(canvas) {
    this.canvas = canvas;
    this.keys = new Set();
    this.mouse = { x: 640, y: 300, down: false, clicked: false };
    this.itemPressed = false;
    this.pausePressed = false;
    this.mutePressed = false;
    this.restartPressed = false;

    window.addEventListener("keydown", (e) => {
      const k = e.key.toLowerCase();
      if (["arrowup", "arrowdown", "arrowleft", "arrowright", " "].includes(k)) e.preventDefault();
      if (!e.repeat) {
        if (k === " " || k === "enter") this.itemPressed = true;
        if (k === "p" || k === "escape") this.pausePressed = true;
        if (k === "m") this.mutePressed = true;
        if (k === "r") this.restartPressed = true;
      }
      this.keys.add(k);
    });
    window.addEventListener("keyup", (e) => this.keys.delete(e.key.toLowerCase()));

    const toCanvas = (e) => {
      const r = canvas.getBoundingClientRect();
      return {
        x: (e.clientX - r.left) * (canvas.width / r.width),
        y: (e.clientY - r.top) * (canvas.height / r.height),
      };
    };
    canvas.addEventListener("mousemove", (e) => Object.assign(this.mouse, toCanvas(e)));
    canvas.addEventListener("mousedown", (e) => {
      Object.assign(this.mouse, toCanvas(e));
      if (e.button === 0) { this.mouse.down = true; this.mouse.clicked = true; }
      if (e.button === 2) this.itemPressed = true;
    });
    window.addEventListener("mouseup", () => { this.mouse.down = false; });
    canvas.addEventListener("contextmenu", (e) => e.preventDefault());
  }

  get steer() {
    let s = 0;
    if (this.keys.has("arrowleft") || this.keys.has("a")) s -= 1;
    if (this.keys.has("arrowright") || this.keys.has("d")) s += 1;
    return s;
  }

  get throttle() {
    if (this.keys.has("arrowup") || this.keys.has("w")) return 1;
    if (this.keys.has("arrowdown") || this.keys.has("s")) return -1;
    return 0;
  }

  get drifting() {
    return this.keys.has("shift") || this.keys.has("x");
  }

  // One-shot flags are consumed once per frame by the game loop.
  consume() {
    const out = {
      item: this.itemPressed, pause: this.pausePressed,
      mute: this.mutePressed, restart: this.restartPressed,
      click: this.mouse.clicked,
    };
    this.itemPressed = this.pausePressed = this.mutePressed = false;
    this.restartPressed = this.mouse.clicked = false;
    return out;
  }
}
