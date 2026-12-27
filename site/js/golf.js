/*
 * The golf game in the square_impact scene. flight.js decides how far the ball
 * goes, stage.js prints the picture, and this file does the rest: the pull by
 * mouse, touch or keyboard, the drawing and the score. Nothing is saved.
 *
 * GOLF.start(), GOLF.stop()  show the game, or go back to the project's scene
 */
const GOLF = (() => {
  const $ = selector => document.querySelector(selector);
  const ball = $('#ball'), again = $('#again'), note = $('#note'), said = $('#said');
  const HELP = note.textContent;
  const { STEP, MIN_POWER, MAX_AIM, clamp } = FLIGHT;

  const SPEED = 2.2; // the flight is played faster than it would be
  const HOLD = 1500; // milliseconds to full power with the space bar

  // The camera, in yards and in parts of the stage's height. #ball in site.css sits around TEE.
  const HORIZON = .33, TEE = .76, BEHIND = 160, HEIGHT = 19;
  const FAIRWAY = 42, MARKS = [50, 100, 150, 200, 250, 300]; // yards: half the width, and the distance lines

  let playing = false, state = 'ready'; // ready, pulling, flying or done
  let power = 0, aim = 0, keyAim = 0, best = 0;
  let pointer = null, held = null; // what is pulling: a pointer, or the space bar since a moment
  let shot = null, hitAt = null;

  /* ---- the score and the readouts ---- */

  const yards = value => `${Math.round(value)} yd`;
  const side = (value, unit) => (Math.round(value) ? `${Math.abs(Math.round(value))}${unit} ${value > 0 ? 'right' : 'left'}` : 'straight');

  function put(element, text) {
    if (element.textContent !== text) element.textContent = text;
  }

  function readouts(distance = 0) {
    const percent = Math.round(power * 100), bars = Math.round(power * 10);
    put($('#power'), `POWER [${'#'.repeat(bars)}${'-'.repeat(10 - bars)}] ${String(percent).padStart(3)}%`);
    put($('#yards'), yards(distance));
    put($('#best'), `best ${yards(best)}`);
    again.hidden = state !== 'done';
  }

  /* ---- one shot, from the pull to the result ---- */

  function ready(text = HELP) {
    state = 'ready';
    pointer = held = shot = null;
    power = 0;
    aim = keyAim;
    ball.classList.remove('held');
    put(note, aim && text === HELP ? `Aim ${side(aim, '°')}` : text);
    readouts();
    STAGE.redraw();
  }

  function startPull() {
    ready();
    state = 'pulling';
    ball.classList.add('held');
  }

  function setPull(next, angle) {
    power = next;
    aim = angle;
    put(note, `Aim ${side(aim, '°')}`);
    readouts();
    STAGE.redraw();
  }

  function cancel() {
    if (state === 'pulling') ready();
  }

  function release() {
    if (state !== 'pulling') return;
    if (power < MIN_POWER) return ready(held === null ? 'Pull back a little farther' : 'Hold space a little longer');
    pointer = held = null;
    ball.classList.remove('held');
    state = 'flying';
    shot = FLIGHT.shot(power);
    hitAt = null; // the next frame sets it
    said.textContent = ''; // so that the same result twice is read out twice
    put(note, 'In the air');
    readouts();
    STAGE.redraw();
  }

  function finish() {
    state = 'done';
    const total = Math.round(shot.total), record = total > best;
    best = Math.max(best, total);
    const off = side(shot.total * Math.sin(aim * Math.PI / 180), ' yd');
    put(note, `${off[0].toUpperCase()}${off.slice(1)}${record ? '. New best' : ''}`);
    readouts(total);
    said.textContent = `${total} yards, ${off.replace('yd', 'yards')}. Best ${best} yards.`;
  }

  /* ---- mouse and touch ---- */

  ball.addEventListener('pointerdown', e => {
    if (e.button || pointer !== null || held !== null || state === 'flying') return;
    startPull();
    // Full power is a comfortable drag that still fits below the ball on a phone.
    pointer = { id: e.pointerId, x: e.clientX, y: e.clientY, full: clamp($('#stage').clientHeight * .3, 90, 200) };
    ball.setPointerCapture(e.pointerId);
  });
  ball.addEventListener('pointermove', e => {
    if (e.pointerId !== pointer?.id) return;
    const pulled = FLIGHT.pull(e.clientX - pointer.x, e.clientY - pointer.y, pointer.full);
    setPull(pulled.power, pulled.aim);
  });
  ball.addEventListener('pointerup', e => { if (e.pointerId === pointer?.id) release(); });
  for (const type of ['pointercancel', 'lostpointercapture']) {
    ball.addEventListener(type, e => { if (e.pointerId === pointer?.id) cancel(); });
  }
  again.addEventListener('click', () => {
    ready();
    ball.focus({ preventScroll: true });
  });

  /* ---- keys ---- */

  addEventListener('keydown', e => {
    if (!playing || e.metaKey || e.ctrlKey || e.altKey || e.target.closest('input, a, button')) return;
    if (e.key === ' ') {
      e.preventDefault();
      if (e.repeat || pointer !== null || held !== null || state === 'flying') return;
      startPull();
      held = performance.now();
    } else if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
      e.preventDefault();
      if (pointer !== null || state === 'flying') return;
      keyAim = clamp(keyAim + (e.key === 'ArrowLeft' ? -1 : 1), -MAX_AIM, MAX_AIM);
      if (held === null) ready(`Aim ${side(keyAim, '°')}`);
    }
  });
  addEventListener('keyup', e => {
    if (e.key !== ' ' || held === null) return;
    e.preventDefault();
    setPull(clamp((performance.now() - held) / HOLD, 0, 1), keyAim);
    release();
  });

  // The release may never arrive after these.
  addEventListener('blur', cancel);
  addEventListener('resize', cancel);
  document.addEventListener('visibilitychange', cancel);

  /* ---- the picture ---- */

  // A small number that looks random but is always the same for a place.
  function speckle(x, y) {
    const n = Math.sin(x * 127.1 + y * 311.7) * 43758.5453;
    return n - Math.floor(n);
  }

  // From yards (across, up, away) to pixels.
  function project({ W, H }, x, y, z) {
    const near = 1 / (z + BEHIND);
    return [W / 2 + W * 1.3 * x * near, H * (HORIZON + (TEE - HORIZON) * BEHIND * (1 - y / HEIGHT) * near)];
  }

  const rowOf = (stage, z) => Math.round(project(stage, 0, 0, z)[1] / stage.ch - .5);

  function stroke(o, points, width, color) {
    o.strokeStyle = color;
    o.lineWidth = width;
    o.beginPath();
    points.forEach(([x, y], i) => (i ? o.lineTo(x, y) : o.moveTo(x, y)));
    o.stroke();
  }

  function dot(o, [x, y], r, color) {
    o.fillStyle = color;
    o.beginPath();
    o.arc(x, y, r, 0, Math.PI * 2);
    o.fill();
  }

  function draw(o, t, stage) {
    const { W, H, cw, ch, still } = stage;
    if (held !== null) setPull(clamp((performance.now() - held) / HOLD, 0, 1), keyAim);

    let at = 0;
    if (state === 'flying') {
      hitAt ??= t;
      at = still ? shot.path.length : (t - hitAt) * SPEED / STEP | 0;
      if (at >= shot.path.length - 1) finish();
      else readouts(shot.path[at][0]);
    }
    if (shot) at = Math.min(shot.path.length - 1, state === 'done' ? Infinity : at);

    const sin = Math.sin(aim * Math.PI / 180), cos = Math.cos(aim * Math.PI / 180);
    const spot = ([along, up]) => project(stage, along * sin, up, along * cos);
    const tee = project(stage, 0, 0, 0), size = Math.max(14, H * .04);

    o.save();
    o.setTransform(1 / cw, 0, 0, 1 / ch, 0, 0); // draw in pixels
    o.lineCap = o.lineJoin = 'round';

    if (state === 'ready' || state === 'pulling') {
      o.setLineDash([ch * .8, ch * 1.6]);
      stroke(o, [spot([12, 0]), spot([40 + 200 * power, 0])], ch * .7, '#aaa');
      o.setLineDash([]);
      if (power) { // the pull, like a stretched slingshot
        // It ends above the power readout.
        const length = (H * (1 - TEE) - 62) * power + size, end = [tee[0] - sin * length, tee[1] + cos * length];
        stroke(o, [tee, end], ch * .8, '#bbb');
        dot(o, end, ch * .8, '#fff');
      }
    }
    if (shot) stroke(o, shot.path.slice(0, at + 1).map(spot), ch * .9, '#ddd');

    const [x, y] = shot ? spot(shot.path[at]) : tee;
    const r = shot ? Math.max(ch * .75, size * BEHIND / (shot.path[at][0] * cos + BEHIND)) : size;
    dot(o, [x, y - r * .6], r + ch * .5, '#000'); // an edge, so it stands out from the turf
    dot(o, [x, y - r * .6], r, '#fff');
    o.restore();
  }

  // The trees, the turf and the distance lines go behind what is drawn.
  function shade(L, stage) {
    const { W, H, cols, rows, cw, ch } = stage, ground = HORIZON * H, lines = new Map();
    const behind = (i, v) => { if (L[i] < .02) L[i] = v; };
    for (const z of MARKS) lines.set(rowOf(stage, z), project(stage, FAIRWAY, 0, z)[0] - W / 2);
    for (let row = 0; row < rows; row++) {
      const y = (row + .5) * ch, below = y - ground;
      if (below < -ch * 3) continue;
      const away = (TEE - HORIZON) * BEHIND * H / Math.max(1, below); // yards from the camera
      const edge = 1.3 * W * FAIRWAY / away, line = lines.get(row);
      for (let col = 0; col < cols; col++) {
        const i = row * cols + col, across = Math.abs((col + .5) * cw - W / 2), spot = speckle(col, row);
        if (below < 0) {
          if (-below / ch < .6 + 2.2 * speckle(col >> 1, 1)) behind(i, .24);
        } else if (across < line && col % 2) behind(i, .5);
        else if (across < edge) behind(i, (away / 20 & 1 ? .07 : .13) + .04 * spot); // mown in stripes
        else if (spot > .55) behind(i, .05); // the rough
      }
    }
  }

  // The distances, printed as text into the grid.
  function labels(stage) {
    const found = [];
    for (const z of MARKS) {
      const right = z % 100 === 0, [x] = project(stage, right ? FAIRWAY + 4 : -FAIRWAY - 4, 0, z), text = String(z);
      found.push({ text, col: Math.round(x / stage.cw) + (right ? 0 : -text.length), row: rowOf(stage, z) });
    }
    return found;
  }

  const scene = { draw, shade, labels, busy: () => held !== null };

  function start() {
    if (playing) return;
    playing = true;
    ready();
    STAGE.play(scene);
  }

  function stop() {
    if (!playing) return;
    ready();
    playing = false;
    STAGE.play(null);
  }

  return { start, stop };
})();
