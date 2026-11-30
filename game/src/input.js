// The Gilded Wake — input.js
// Keyboard and mouse, kept as plain state the rest of the game reads: which
// keys are down, where the mouse points on the chart, and whether a shot was
// asked for since the last frame. main.js turns the state into orders.

export function makeInput(canvas) {
  const input = {
    keys: new Set(),
    mouseScreen: { x: 0, y: 0 },
    mouseWorld: { x: 0, y: 0 },
    mouseDown: false,
    fireAsked: false,
    wakeAudio: null, // set by main.js; called on the first gesture

    // The player's helm order this frame: -1 (port) .. 1 (starboard).
    helm() {
      let h = 0;
      if (this.keys.has('arrowleft') || this.keys.has('a')) h -= 1;
      if (this.keys.has('arrowright') || this.keys.has('d')) h += 1;
      return h;
    },
    // The sail order: raise with W/up, lower with S/down, hold otherwise.
    sailDelta() {
      let d = 0;
      if (this.keys.has('arrowup') || this.keys.has('w')) d += 1;
      if (this.keys.has('arrowdown') || this.keys.has('s')) d -= 1;
      return d;
    },
  };

  window.addEventListener('keydown', (e) => {
    const k = e.key.toLowerCase();
    if (['arrowleft', 'arrowright', 'arrowup', 'arrowdown', ' '].includes(k)) e.preventDefault();
    if (k === ' ') input.fireAsked = true;
    input.keys.add(k);
    if (input.wakeAudio) input.wakeAudio();
  });
  window.addEventListener('keyup', (e) => input.keys.delete(e.key.toLowerCase()));
  window.addEventListener('blur', () => input.keys.clear());

  canvas.addEventListener('mousemove', (e) => {
    const r = canvas.getBoundingClientRect();
    input.mouseScreen.x = ((e.clientX - r.left) / r.width) * canvas.width;
    input.mouseScreen.y = ((e.clientY - r.top) / r.height) * canvas.height;
  });
  canvas.addEventListener('mousedown', (e) => {
    if (e.button === 0) {
      input.mouseDown = true;
      input.fireAsked = true;
      if (input.wakeAudio) input.wakeAudio();
    }
  });
  window.addEventListener('mouseup', () => { input.mouseDown = false; });

  return input;
}
