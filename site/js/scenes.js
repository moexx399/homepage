/*
 * One scene per project, keyed by the project's data-project name.
 *
 * draw(o, t) paints a small greyscale picture on a black canvas. The origin is
 * the middle of the stage, 1 unit is about a third of its shorter side, and t
 * is the time in seconds. stage.js then prints the brightness as characters.
 *
 * A scene can have shade(L, view, t) instead of, or after, draw: it writes
 * brightness (0 to 1) straight into the grid L, one value per character.
 */
const SCENES = (() => {
  const TURN = Math.PI * 2;

  function arc(o, x, y, r, from = 0, to = TURN) {
    o.beginPath();
    o.arc(x, y, r, from, to);
  }

  function line(o, ...points) {
    o.beginPath();
    points.forEach(([x, y], i) => (i ? o.lineTo(x, y) : o.moveTo(x, y)));
  }

  function vaultDoor(o, t, { prompt }) {
    o.lineCap = 'round';
    o.strokeStyle = '#777';
    o.lineWidth = .05;
    if (!prompt) { // two arrows chasing each other around the door
      for (const start of [0, Math.PI]) {
        const q = t * .5 + start;
        arc(o, 0, 0, 1.22, q, q + 2.3);
        o.stroke();
        o.fillStyle = '#999';
        o.save();
        o.rotate(q + 2.38);
        line(o, [1.08, 0], [1.36, 0], [1.22, .18]);
        o.fill();
        o.restore();
      }
    }

    const metal = o.createLinearGradient(-1, -1, 1, 1);
    metal.addColorStop(0, '#fff');
    metal.addColorStop(1, '#555');
    o.fillStyle = metal;
    arc(o, 0, 0, .98);
    o.fill();
    o.fillStyle = '#111';
    for (let i = 0; i < 12; i++) { // bolts
      const a = i * TURN / 12;
      arc(o, .83 * Math.cos(a), .83 * Math.sin(a), .05);
      o.fill();
    }

    o.fillStyle = '#0a0a0a';
    arc(o, 0, 0, .68);
    o.fill();
    o.strokeStyle = '#666';
    o.lineWidth = .025;
    for (let i = 0; i < 40; i++) { // dial marks
      const c = Math.cos(i * TURN / 40), s = Math.sin(i * TURN / 40);
      line(o, [.58 * c, .58 * s], [.64 * c, .64 * s]);
      o.stroke();
    }

    const spokes = prompt ? 6 : 3;
    o.save();
    o.rotate(Math.sin(t * .7) * 1.9 + Math.sin(t * 1.9) * .25);
    o.strokeStyle = '#eee';
    o.fillStyle = '#fff';
    o.lineWidth = .1;
    for (let i = 0; i < spokes; i++) {
      const a = i * TURN / spokes - TURN / 4, c = Math.cos(a), s = Math.sin(a);
      line(o, [.2 * c, .2 * s], [.46 * c, .46 * s]);
      o.stroke();
      arc(o, .48 * c, .48 * s, .085);
      o.fill();
    }
    o.restore();

    o.fillStyle = prompt ? '#000' : '#fff';
    arc(o, 0, 0, .25);
    o.fill();
    if (prompt) { // a small ">_" in the hub
      o.strokeStyle = '#fff';
      o.lineWidth = .06;
      arc(o, 0, 0, .25);
      o.stroke();
      line(o, [-.1, -.09], [0, 0], [-.1, .09]);
      o.stroke();
      if (t % 1 < .6) o.strokeRect(.05, .08, .07, .001);
    }
  }

  // Three checks that take turns failing, running and passing.
  function checks(o, t) {
    o.lineCap = 'round';
    o.lineWidth = .13;
    const phase = Math.floor(t / 2.2) % 3;
    [1.6, 1.15, 1.4].forEach((length, r) => {
      const y = (r - 1) * .72, state = (r + phase) % 3;
      o.strokeStyle = '#fff';
      o.save();
      o.translate(-.95, y);
      if (state === 0) {
        o.beginPath();
        o.moveTo(-.18, -.18);
        o.lineTo(.18, .18);
        o.moveTo(.18, -.18);
        o.lineTo(-.18, .18);
      } else if (state === 1) {
        arc(o, 0, 0, .2, t * 5, t * 5 + 4.6);
      } else {
        line(o, [-.2, .02], [-.05, .17], [.22, -.17]);
      }
      o.stroke();
      o.restore();
      o.fillStyle = '#444';
      o.fillRect(-.45, y - .12, length, .24);
      o.fillStyle = state === 0 ? '#fff' : '#aaa';
      o.fillRect(-.45, y - .12, length * (state === 1 ? t / 2.2 % 1 : 1), .24);
    });
  }

  function infinity(o, t) {
    for (let i = 0; i < 260; i++) {
      const a = i / 260 * TURN, d = 1 + Math.sin(a) ** 2;
      const glow = (((i / 260 - t * .16) % 1 + 1) % 1) ** 2;
      const v = 50 + 205 * glow | 0;
      o.fillStyle = `rgb(${v},${v},${v})`;
      arc(o, 1.28 * Math.cos(a) / d, 1.28 * Math.sin(a) * Math.cos(a) / d * 1.25, .07 + .15 * glow);
      o.fill();
    }
  }

  const DIMPLES = Array.from({ length: 170 }, (_, i) => {
    const y = 1 - 2 * (i + .5) / 170, r = Math.sqrt(1 - y * y), a = i * 2.39996;
    return [r * Math.cos(a), y, r * Math.sin(a)];
  });

  function golfBall(L, { W, H, cols, rows, cw, ch, R }, t) {
    const c = Math.cos(t * .8), s = Math.sin(t * .8), size = R * 1.15;
    const dimples = DIMPLES.map(([px, py, pz]) => {
      const x = px * c + pz * s, z = -px * s + pz * c;
      return [x * .94 - py * .34, x * .34 + py * .94, z];
    }).filter(p => p[2] > -.1);
    for (let y = 0; y < rows; y++) {
      for (let x = 0; x < cols; x++) {
        const X = ((x + .5) * cw - W / 2) / size, Y = ((y + .5) * ch - H / 2) / size, q = X * X + Y * Y;
        if (q > 1) continue;
        const Z = Math.sqrt(1 - q);
        let v = Math.max(.08, X * -.5 + Y * -.6 + Z * .63);
        for (const p of dimples) {
          if (X * p[0] + Y * p[1] + Z * p[2] > .9925) {
            v *= .38 + .3 * (X - p[0] + Y - p[1]) * 8;
            break;
          }
        }
        L[y * cols + x] = Math.min(1, Math.max(.04, v * 1.05));
      }
    }
  }

  // A real swing filmed by square_impact, stacked in one tall image. The still
  // background is removed and the camera's 4x horizontal stretch is undone.
  const footage = {
    src: '/images/square-impact-swing.webp',
    frames: 24,
    image: null,
    state: 'idle', // idle, loading, ready or failed
    load(done) {
      if (footage.state === 'loading' || footage.state === 'ready') return;
      footage.state = 'loading';
      footage.image = new Image();
      footage.image.onload = () => { footage.state = 'ready'; done(); };
      footage.image.onerror = () => { footage.state = 'failed'; done(); };
      footage.image.src = footage.src;
    },
  };

  // How long each frame stays up, in seconds: slowest while the ball is struck.
  const HOLD = Array.from({ length: footage.frames }, (_, i) => (i < 11 ? .09 : i < 19 ? .3 : .13));
  HOLD[0] = .5;
  HOLD[footage.frames - 1] = .9;
  const SWING = HOLD.reduce((a, b) => a + b);
  // With reduced motion stage.js shows only t = 1001.2: make that the strike.
  const STRIKE = HOLD.slice(0, 12).reduce((a, b) => a + b) + .1 - 1001.2;

  function impact(o, t, { W, H, cw, ch }) {
    if (footage.state !== 'ready') return;
    const { image, frames } = footage, width = image.naturalWidth, height = image.naturalHeight / frames;
    let left = ((t + STRIKE) % SWING + SWING) % SWING, now = 0;
    while (now < frames - 1 && left >= HOLD[now]) left -= HOLD[now++];
    // Fill the stage, but on a very wide one keep the ball and club in view.
    const scale = Math.min(Math.max(W / width, H / height), 1.5 * H / height);
    o.setTransform(scale / cw, 0, 0, scale / ch, (W - width * scale) / 2 / cw, (H - height * scale) / ch);
    o.globalCompositeOperation = 'lighten';
    if (width * scale < W) { // carry the turf on to both sides
      const turf = 104, side = (W / scale - width) / 2;
      o.drawImage(image, 0, turf, 40, height - turf, -side, turf, side, height - turf);
      o.drawImage(image, 0, turf, 40, height - turf, width, turf, side, height - turf);
    }
    for (let i = Math.max(0, now - 7); i <= now; i++) { // earlier frames fade into a trail
      o.globalAlpha = i === now ? 1 : .55 * .78 ** (now - i);
      o.drawImage(image, 0, i * height, width, height, 0, 0, width, height);
    }
    o.globalAlpha = 1;
    o.globalCompositeOperation = 'source-over';
  }

  return {
    vaultctx: { draw: (o, t) => vaultDoor(o, t, { prompt: false }) },
    vaultui: { draw: (o, t) => vaultDoor(o, t, { prompt: true }) },
    ghstat: { draw: checks },
    infi9: { draw: infinity },
    'pureplay-accessory-go': { shade: golfBall },
    square_impact: { draw: impact, footage, caption: 'A real shot at 500 fps. Drag to swing' },
  };
})();
