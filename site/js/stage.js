/*
 * The stage: draws the selected project's scene as a small picture, then prints
 * its brightness as characters. The scenes themselves are in scenes.js.
 *
 * STAGE.pick(project)   show this project's scene; it needs { scene, color }.
 *                       Call it again after a change of theme
 * STAGE.cover(covered)  stop drawing while a view covers the stage
 * STAGE.play(scene)     show the golf game instead, until STAGE.play(null). It can
 *                       also have labels(stage), text for the grid, and busy(),
 *                       true if it needs every frame even with reduced motion
 * STAGE.redraw()        ask for a frame, after the game has changed
 */
const STAGE = (() => {
  const $ = selector => document.querySelector(selector);
  const stillness = matchMedia('(prefers-reduced-motion: reduce)');

  const RAMP = ' .,:;-~+=*xoahkbdpqwmZO0QLCJUYX%B8&WM#@';
  const canvas = $('#scene'), g = canvas.getContext('2d');
  const small = document.createElement('canvas'), o = small.getContext('2d', { willReadFrequently: true });
  let W = 0, H = 0, cols = 0, rows = 0, cw = 1, ch = 1, font = '';
  let mouseX = -1e4, mouseY = -1e4, dragFrom = null, dragged = 0;
  let clock = 1.2, lastFrame = 0, pickedAt = -1e9, request = 0, onScreen = true;
  let project = null, game = null, covered = false, paper = '', shades = [];

  function measure() {
    if (covered) return; // a view can make the stage very tall; uncovering measures again
    const box = $('#stage').getBoundingClientRect(), scale = Math.min(devicePixelRatio || 1, 2);
    W = box.width;
    H = box.height;
    canvas.width = W * scale;
    canvas.height = H * scale;
    g.setTransform(scale, 0, 0, scale, 0, 0);
    const size = W < 600 ? 8 : 11;
    font = g.font = `700 ${size}px 'JetBrains Mono',monospace`;
    g.textBaseline = 'top';
    ch = size * 1.08;
    cw = g.measureText('M').width;
    cols = small.width = Math.ceil(W / cw);
    rows = small.height = Math.ceil(H / ch);
    redraw();
  }

  function brightness(scene, t) {
    const R = Math.min(W, H) * .34, stage = { W, H, cols, rows, cw, ch, R, still: stillness.matches };
    o.setTransform(1, 0, 0, 1, 0, 0);
    o.fillStyle = '#000';
    o.fillRect(0, 0, cols, rows);
    o.setTransform(R / cw, 0, 0, R / ch, cols / 2, rows / 2);
    scene.draw?.(o, t, stage);
    const pixels = o.getImageData(0, 0, cols, rows).data, L = new Float32Array(cols * rows);
    for (let i = 0; i < L.length; i++) L[i] = pixels[i * 4] / 255;
    scene.shade?.(L, stage, t);
    const marks = new Map(); // characters to print as they are
    for (const { text, col, row } of scene.labels?.(stage) || []) {
      [...text].forEach((char, i) => { if (col + i >= 0 && col + i < cols) marks.set(row * cols + col + i, char); });
    }
    return { L, marks };
  }

  // The color, faded into the background. Both are written like #0c0f14.
  function fade(color, background, k) {
    const [a, b] = [color, background].map(hex => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16)));
    return `rgb(${a.map((v, i) => Math.round(v * k + b[i] * (1 - k)))})`;
  }

  function print({ L, marks }, now, settled) {
    // Four passes, one per shade, so each line of text is drawn in one go.
    g.fillStyle = paper;
    g.fillRect(0, 0, W, H);
    g.font = font;
    for (let y = 0; y < rows; y++) {
      const text = ['', '', '', ''];
      for (let x = 0; x < cols; x++) {
        let v = L[y * cols + x], char = ' ', shade = 0;
        const dx = (x - mouseX) * cw, dy = (y - mouseY) * ch, far = Math.sqrt(dx * dx + dy * dy);
        if (far < 130) v = Math.min(1, v + (1 - far / 130) * .42 * (.6 + .4 * Math.sin(far * .15 - now * .007)));
        if (settled < 1 && Math.random() > settled && (v > .05 || Math.random() < .12)) {
          char = RAMP[2 + Math.random() * (RAMP.length - 2) | 0];
          shade = 1 + (Math.random() * 3 | 0);
        } else if (v > .035) {
          char = RAMP[Math.min(RAMP.length - 1, 1 + v * (RAMP.length - 1) | 0)];
          shade = v > .78 ? 3 : v > .45 ? 2 : v > .2 ? 1 : 0;
        }
        if (marks.size && marks.has(y * cols + x)) {
          char = marks.get(y * cols + x);
          shade = 3;
        }
        for (let q = 0; q < 4; q++) text[q] += q === shade ? char : ' ';
      }
      text.forEach((s, q) => {
        if (!s.trim()) return;
        g.fillStyle = shades[q];
        g.fillText(s, 0, y * ch);
      });
    }
  }

  // Asks for one frame. With motion allowed, each frame asks for the next one.
  function redraw() {
    if (!request && !document.hidden && onScreen && project && !covered && cols && rows) request = requestAnimationFrame(frame);
  }

  function frame(now) {
    request = 0;
    if (!cols || !rows) return; // the stage has lost its size since; measure() asks again
    const still = stillness.matches;
    if (!still || game?.busy()) redraw();
    if (!still) {
      if (now - lastFrame < 30) return;
      if (dragFrom === null) clock += Math.min(.1, (now - lastFrame) / 1000);
    }
    lastFrame = now;
    print(brightness(game || project.scene, 1000 + clock + dragged), now, still ? 1 : Math.min(1, (now - pickedAt) / 650));
  }

  canvas.addEventListener('pointerdown', e => {
    if (e.button || game) return;
    dragFrom = e.clientX;
    canvas.setPointerCapture(e.pointerId);
    canvas.classList.add('held');
  });
  canvas.addEventListener('pointermove', e => {
    if (dragFrom === null) return;
    dragged += (e.clientX - dragFrom) * .012;
    dragFrom = e.clientX;
    redraw();
  });
  for (const type of ['pointerup', 'pointercancel']) {
    canvas.addEventListener(type, () => {
      dragFrom = null;
      canvas.classList.remove('held');
    });
  }
  $('#stage').addEventListener('pointermove', e => {
    if (stillness.matches || game) return;
    const box = canvas.getBoundingClientRect();
    mouseX = (e.clientX - box.left) / cw;
    mouseY = (e.clientY - box.top) / ch;
  });
  $('#stage').addEventListener('pointerleave', () => { mouseX = -1e4; });

  function caption() {
    const { scene } = project, state = scene.footage?.state;
    $('#cap').textContent = state === 'loading' ? 'Loading footage'
      : state === 'failed' ? 'The footage didn’t load'
      : scene.caption || 'Drag to play';
  }

  function footageDone() {
    caption();
    redraw();
  }

  function pick(next) {
    project = next;
    const theme = getComputedStyle(document.documentElement);
    paper = theme.getPropertyValue('--bg').trim();
    shades = [fade(project.color, paper, .4), fade(project.color, paper, .68), project.color, theme.getPropertyValue('--bright').trim()];
    project.scene.footage?.load(footageDone);
    caption();
    pickedAt = performance.now();
    dragged = 0;
    redraw();
  }

  function cover(value) {
    covered = value;
    if (!covered) measure();
  }

  function play(scene) {
    game = scene;
    dragFrom = null;
    canvas.classList.remove('held');
    mouseX = -1e4;
    pickedAt = performance.now();
    redraw();
  }

  measure();
  new ResizeObserver(measure).observe($('#stage'));
  new IntersectionObserver(([entry]) => {
    onScreen = entry.isIntersecting;
    redraw();
  }).observe($('#stage'));
  document.fonts.load(font).then(measure, () => {});
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      cancelAnimationFrame(request);
      request = 0;
    } else redraw();
  });
  stillness.addEventListener('change', redraw);

  // Fetch the footage last, and only on request when the visitor saves data.
  function prefetch() {
    if (navigator.connection?.saveData) return;
    Object.values(SCENES).forEach(scene => scene.footage?.load(footageDone));
  }
  if (document.readyState === 'complete') prefetch();
  else addEventListener('load', prefetch);

  return { pick, cover, play, redraw };
})();
