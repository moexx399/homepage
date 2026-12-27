/*
 * Selection, views, shareable addresses, keys and the `:` command line.
 * The projects and all text live in index.html. This file only adds behaviour.
 */
(() => {
  const $ = selector => document.querySelector(selector);
  const list = $('#list'), input = $('#in'), stage = $('#stage'), zoom = $('#zoom');
  const buttons = document.querySelectorAll('nav button');

  const projects = [...list.querySelectorAll('.item')].map(row => {
    const id = row.dataset.project, about = $(`[data-about="${id}"]`);
    return {
      id,
      row,
      about,
      detail: $(`[data-detail="${id}"]`),
      name: row.firstElementChild.textContent,
      color: getComputedStyle(row).getPropertyValue('--c').trim() || '#facc15',
      scene: SCENES[id] || {},
    };
  });

  // The project list is always there. Every other view covers the stage.
  const views = { projects: null, details: $('#details'), contributions: $('#contributions'), about: $('#about') };
  const security = $('#security');
  // These ids make the links work without JavaScript. With it, readAddress() opens
  // the views, and the browser's own jump would move the scroll position and the focus.
  for (const element of [views.contributions, views.about, security, ...projects.map(p => p.detail)]) element.removeAttribute('id');

  let selected = 0, shown = 'projects', section = null, openedFromRow = false;

  /* ---- choosing a project and a view ---- */

  function pick(index) {
    const hadFocus = list.contains(document.activeElement);
    selected = (index + projects.length) % projects.length;
    const project = projects[selected];
    document.documentElement.style.setProperty('--a', project.color);
    projects.forEach((p, i) => {
      p.row.setAttribute('aria-selected', i === selected);
      p.row.tabIndex = i === selected ? 0 : -1;
      p.about.hidden = p.detail.hidden = i !== selected;
    });
    if (hadFocus) project.row.focus();
    $('#count').textContent = `${selected + 1} / ${projects.length}`;
    STAGE.pick(project);
  }

  // Changes what is on screen, but not the address. `part` is a section of the view.
  function display(name, index, part = null) {
    const before = shown, view = views[name];
    const hadFocus = views[before]?.contains(document.activeElement);
    if (index !== undefined) pick(index);
    shown = name;
    section = part;
    if (name !== before) {
      if (name === 'details') openedFromRow = list.contains(document.activeElement);
      for (const [key, element] of Object.entries(views)) if (element) element.hidden = key !== name;
      const current = name === 'details' ? 'projects' : name;
      buttons.forEach(b => b.setAttribute('aria-current', b.dataset.view === current));
      stage.classList.toggle('covered', Boolean(view));
      STAGE.cover(Boolean(view));
    }
    const project = projects[selected];
    if (view) {
      const title = (part ? security : name === 'details' ? project.detail : view).querySelector('h2');
      // Stepping from the list keeps the focus there. Otherwise it goes to the view.
      if (name !== before || hadFocus || index === undefined) title.focus({ preventScroll: true });
      view.scrollTop = 0;
      (part ? title : stage).scrollIntoView();
    } else if (hadFocus) {
      if (before !== 'details') $(`[data-view=${before}]`).focus();
      else if (openedFromRow) project.row.focus();
      else project.about.querySelector('.details').focus();
    }
  }

  /* ---- shareable addresses, such as #infi9/details ---- */

  // An address is only ever looked up here. It is never put into the page.
  const routes = new Map([
    ['contributions', ['contributions']],
    ['about', ['about']],
    ['security', ['about', undefined, 'security']],
  ]);
  projects.forEach((p, i) => {
    routes.set(p.id, ['projects', i]);
    routes.set(`${p.id}/details`, ['details', i]);
  });

  function address() {
    const { id } = projects[selected];
    return `#${{ projects: id, details: `${id}/details` }[shown] || section || shown}`;
  }

  function show(name, index, part) {
    const moved = name !== shown;
    display(name, index, part);
    if (location.hash === address()) return;
    try {
      // Only a new view is a step for the back button, not every project.
      history[moved ? 'pushState' : 'replaceState'](null, '', address());
    } catch { /* Safari limits how often this may change, such as while j is held down */ }
  }

  function readAddress() {
    if (zoom.open) zoom.close();
    const route = routes.get(location.hash.slice(1));
    if (route) return display(...route);
    display('projects', 0);
    if (location.hash) history.replaceState(null, '', location.pathname + location.search);
  }

  /* ---- actions ---- */

  // Rows and j/k stay in the details when those are open.
  const step = index => show(shown === 'details' ? 'details' : 'projects', index);
  const next = () => step(selected + 1), previous = () => step(selected - 1);
  const details = () => show('details');
  const close = () => show('projects');

  async function copy(button, text, fallback = text) {
    button.label ??= button.textContent;
    clearTimeout(button.timer);
    let copied = true;
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      copied = false; // no clipboard access: show it instead
    }
    button.textContent = $('#said').textContent = copied ? 'Copied' : fallback;
    button.timer = setTimeout(() => { button.textContent = button.label; }, copied ? 1400 : 8000);
  }

  function copyInstall() {
    if (shown !== 'details') close();
    const { about, detail } = projects[selected], open = shown === 'details', place = open ? detail : about;
    copy(place.querySelector('.install'), place.querySelector(open ? 'pre code' : 'code').textContent, open ? 'Select the text above to copy it' : undefined);
  }

  function run(command) {
    const q = command.trim().replace(/^:/, '').toLowerCase();
    if (!q) return;
    const index = projects.findIndex(p => p.id.startsWith(q) || p.name.startsWith(q));
    input.value = '';
    $('#said').textContent = '';
    if (index >= 0) step(index);
    else if ('resume'.startsWith(q)) location.href = $('#resume').href;
    else if ('github'.startsWith(q)) location.href = $('#github').href;
    else if ('contributions'.startsWith(q) || q === 'oss') show('contributions');
    else if ('about'.startsWith(q)) show('about');
    else if ('security'.startsWith(q)) show('about', undefined, 'security');
    else if ('details'.startsWith(q)) details();
    else if ('projects'.startsWith(q)) close();
    else {
      input.placeholder = $('#said').textContent = `no match for "${q}"`;
      return;
    }
    if (document.activeElement === input) input.blur();
    if (!views[shown]) stage.scrollIntoView({ block: 'nearest' }); // on phones the prompt is far below it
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
      step(i);
    });
    p.row.addEventListener('dblclick', details);
    p.about.querySelector('.install').title = p.about.querySelector('code').textContent;
    p.detail.querySelector('.link').addEventListener('click', e => copy(e.target, `${location.origin}/#${p.id}/details`));
  });

  const onClick = (selector, action) => document.querySelectorAll(selector).forEach(e => e.addEventListener('click', action));
  onClick('#next, #key-next', next);
  onClick('#prev, #key-prev', previous);
  onClick('#key-details', details);
  onClick('.install, #key-copy', copyInstall);
  onClick('.view .close', close);
  buttons.forEach(b => b.addEventListener('click', () => show(b.dataset.view)));
  $('#prompt').addEventListener('submit', e => {
    e.preventDefault();
    run(input.value);
  });

  // Enlarge an image. Without this script the link opens the image itself.
  onClick('.shot', e => {
    if (e.metaKey || e.ctrlKey || e.shiftKey) return;
    e.preventDefault();
    const small = e.currentTarget.querySelector('img'), image = new Image();
    const scale = small.getAttribute('width') < 600 ? 2 : 1;
    image.src = small.currentSrc || small.src;
    image.alt = small.alt;
    image.width = small.getAttribute('width') * scale;
    image.height = small.getAttribute('height') * scale;
    zoom.querySelector('div').replaceChildren(image);
    zoom.showModal();
  });
  onClick('#zoom .close', () => zoom.close());
  zoom.addEventListener('click', e => { if (e.target === zoom) zoom.close(); });

  addEventListener('keydown', e => {
    if (zoom.open) return; // the dialog handles its own keys
    if (e.target === input) {
      if (e.key === 'Escape') input.blur();
      return;
    }
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    const onRow = list.contains(e.target);
    // Arrows scroll the long views.
    if (e.key.startsWith('Arrow') && !onRow && ['details', 'about'].includes(shown)) return;
    const actions = {
      j: next,
      ArrowDown: next,
      k: previous,
      ArrowUp: previous,
      c: copyInstall,
      ':': () => input.focus(),
      '/': () => input.focus(),
      Escape: close,
      // Enter keeps its normal meaning on links and buttons.
      ...((onRow || (shown !== 'details' && !e.target.closest('a, button'))) && { Enter: details }),
      ...(onRow && { ' ': () => {}, Home: () => step(0), End: () => step(projects.length - 1) }),
    };
    if (!Object.hasOwn(actions, e.key)) return;
    e.preventDefault();
    actions[e.key]();
  });

  /* ---- start ---- */

  pick(0);
  readAddress();
  addEventListener('hashchange', readAddress);
})();
