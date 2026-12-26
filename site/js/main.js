/* The projects and their text live in index.html. This file only adds behaviour. */
(() => {
  const $ = selector => document.querySelector(selector);
  const list = $('#list'), panel = $('#panel'), input = $('#in');
  const stillness = matchMedia('(prefers-reduced-motion: reduce)');

  const projects = [...list.querySelectorAll('.item')].map(row => {
    const id = row.dataset.project, about = $(`[data-about="${id}"]`);
    return {
      id,
      row,
      about,
      name: row.firstElementChild.textContent,
      url: row.href,
      install: about.querySelector('code').textContent,
      copyButton: about.querySelector('.cmd'),
      color: getComputedStyle(row).getPropertyValue('--c').trim() || '#facc15',
      scene: SCENES[id] || {},
    };
  });
  let selected = 0;

  /* ---- choosing a project ---- */

  function pick(index) {
    const hadFocus = list.contains(document.activeElement);
    selected = (index + projects.length) % projects.length;
    const project = projects[selected];
    document.documentElement.style.setProperty('--a', project.color);
    projects.forEach((p, i) => {
      p.row.setAttribute('aria-selected', i === selected);
      p.row.tabIndex = i === selected ? 0 : -1;
      p.about.hidden = i !== selected;
    });
    if (hadFocus) project.row.focus();
    $('#count').textContent = `${selected + 1} / ${projects.length}`;
    if (project.scene.footage) project.scene.footage.load(footageDone);
    caption();
    pickedAt = performance.now();
    dragged = 0;
    redraw();
  }

  function caption() {
    const { scene } = projects[selected], state = scene.footage?.state;
    $('#cap').textContent = state === 'loading' ? 'Loading footage'
      : state === 'failed' ? 'The footage didn’t load'
      : scene.caption || 'Drag to play';
  }

  function footageDone() {
    caption();
    redraw();
  }

  function view(name) {
    const open = name === 'contributions', wasOpen = !panel.hidden;
    if (open === wasOpen) return;
    const hadFocus = panel.contains(document.activeElement);
    document.querySelectorAll('nav button').forEach(b => b.setAttribute('aria-current', b.dataset.view === name));
    panel.hidden = !open;
    $('#step').inert = open;
    if (open) $('#panel-title').focus();
    else if (hadFocus) $('[data-view=contributions]').focus();
    redraw();
  }

  function show(index) {
    view('projects');
    pick(index);
  }

  const open = () => { location.href = projects[selected].url; };

  async function copy() {
    view('projects');
    const { copyButton: button, install } = projects[selected];
    clearTimeout(button.timer);
    try {
      await navigator.clipboard.writeText(install);
      button.textContent = 'Copied';
    } catch {
      button.textContent = install; // no clipboard access: show it instead
    }
    button.timer = setTimeout(() => { button.textContent = 'Copy install command'; }, button.textContent === install ? 8000 : 1400);
  }

  function run(command) {
    const q = command.trim().replace(/^:/, '').toLowerCase();
    if (!q) return;
    const index = projects.findIndex(p => p.id.startsWith(q) || p.name.startsWith(q));
    input.value = '';
    if (index >= 0) show(index);
    else if ('resume'.startsWith(q)) location.href = $('#resume').href;
    else if ('github'.startsWith(q)) location.href = $('#github').href;
    else if ('contributions'.startsWith(q) || q === 'oss') view('contributions');
    else if ('projects'.startsWith(q)) view('projects');
    else {
      input.placeholder = $('#said').textContent = `no match for "${q}"`;
      return;
    }
    $('#said').textContent = '';
    if (document.activeElement === input) input.blur();
    $('#stage').scrollIntoView({ block: 'nearest' }); // on phones the prompt is far below it
  }

  /* ---- mouse, touch and keys ---- */

  list.setAttribute('role', 'listbox');
  list.setAttribute('aria-label', 'Projects');
  $('#desc').classList.add('ready');
  projects.forEach((p, i) => {
    p.row.setAttribute('role', 'option');
    p.row.draggable = false;
    p.row.addEventListener('click', e => {
      if (e.metaKey || e.ctrlKey || e.shiftKey) return; // open in a new tab, as with any link
      e.preventDefault();
      show(i);
    });
    p.copyButton.title = p.install;
    p.copyButton.addEventListener('click', copy);
  });

  const onClick = (selector, action) => $(selector).addEventListener('click', action);
  const next = () => show(selected + 1), previous = () => show(selected - 1);
  onClick('#next', next);
  onClick('#prev', previous);
  onClick('#key-next', next);
  onClick('#key-prev', previous);
  onClick('#key-open', open);
  onClick('#key-copy', copy);
  onClick('#panel .close', () => view('projects'));
  document.querySelectorAll('nav button').forEach(b => b.addEventListener('click', () => view(b.dataset.view)));
  $('#prompt').addEventListener('submit', e => {
    e.preventDefault();
    run(input.value);
  });

  addEventListener('keydown', e => {
    if (e.target === input) {
      if (e.key === 'Escape') input.blur();
      return;
    }
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    const onRow = list.contains(e.target);
    const actions = {
      j: next,
      ArrowDown: next,
      k: previous,
      ArrowUp: previous,
      c: copy,
      ':': () => input.focus(),
      '/': () => input.focus(),
      Escape: () => view('projects'),
      // Enter keeps its normal meaning on links and buttons.
      ...((onRow || e.target === document.body) && { Enter: open }),
      ...(onRow && { ' ': () => {}, Home: () => show(0), End: () => show(projects.length - 1) }),
    };
    if (!Object.hasOwn(actions, e.key)) return;
    e.preventDefault();
    actions[e.key]();
  });

  /* ---- the stage: draw a small picture, then print its brightness as characters ---- */

  const RAMP = ' .,:;-~+=*xoahkbdpqwmZO0QLCJUYX%B8&WM#@';
  const canvas = $('#scene'), g = canvas.getContext('2d');
  const small = document.createElement('canvas'), o = small.getContext('2d', { willReadFrequently: true });
  let W = 0, H = 0, cols = 0, rows = 0, cw = 1, ch = 1, font = '';
  let mouseX = -1e4, mouseY = -1e4, dragFrom = null, dragged = 0;
  let clock = 1.2, lastFrame = 0, pickedAt = -1e9, request = 0, onScreen = true;

  function measure() {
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
    const R = Math.min(W, H) * .34, stage = { W, H, cols, rows, cw, ch, R };
    o.setTransform(1, 0, 0, 1, 0, 0);
    o.fillStyle = '#000';
    o.fillRect(0, 0, cols, rows);
    o.setTransform(R / cw, 0, 0, R / ch, cols / 2, rows / 2);
    scene.draw?.(o, t, stage);
    const pixels = o.getImageData(0, 0, cols, rows).data, L = new Float32Array(cols * rows);
    for (let i = 0; i < L.length; i++) L[i] = pixels[i * 4] / 255;
    scene.shade?.(L, stage, t);
    return L;
  }

  function shadeOf(hex, k) {
    const n = parseInt(hex.slice(1), 16);
    return `rgb(${[n >> 16, n >> 8 & 255, n & 255].map(v => v * k | 0)})`;
  }

  function print(L, color, now, settled) {
    // Four passes, one per shade, so each line of text is drawn in one go.
    const shades = [shadeOf(color, .4), shadeOf(color, .68), color, '#fffdf5'];
    g.fillStyle = '#0c0f14';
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
    if (!request && !document.hidden && onScreen && panel.hidden && cols && rows) request = requestAnimationFrame(frame);
  }

  function frame(now) {
    request = 0;
    const still = stillness.matches;
    if (!still) {
      redraw();
      if (now - lastFrame < 30) return;
      if (dragFrom === null) clock += Math.min(.1, (now - lastFrame) / 1000);
    }
    lastFrame = now;
    const { scene, color } = projects[selected];
    print(brightness(scene, 1000 + clock + dragged), color, now, still ? 1 : Math.min(1, (now - pickedAt) / 650));
  }

  canvas.addEventListener('pointerdown', e => {
    if (e.button) return;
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
    if (stillness.matches) return;
    const box = canvas.getBoundingClientRect();
    mouseX = (e.clientX - box.left) / cw;
    mouseY = (e.clientY - box.top) / ch;
  });
  $('#stage').addEventListener('pointerleave', () => { mouseX = -1e4; });

  /* ---- start ---- */

  measure();
  pick(0);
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
    projects.forEach(p => p.scene.footage?.load(footageDone));
  }
  if (document.readyState === 'complete') prefetch();
  else addEventListener('load', prefetch);
})();
