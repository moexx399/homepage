/*
 * Selection, views, shareable addresses, keys and the `:` command line.
 * The projects and all text live in index.html. This file only adds behaviour.
 */
(() => {
  const $ = selector => document.querySelector(selector);
  const list = $('#list'), input = $('#in'), stage = $('#stage'), zoom = $('#zoom');
  const buttons = document.querySelectorAll('nav button'), hint = input.placeholder;

  const projects = [...list.querySelectorAll('.item')].map(row => {
    const id = row.dataset.project, about = $(`[data-about="${id}"]`);
    return {
      id,
      row,
      about,
      detail: $(`[data-detail="${id}"]`),
      name: row.firstElementChild.textContent,
      scene: SCENES[id] || {},
    };
  });

  // The project list is always there. The golf game uses the stage, and every other view covers it.
  const views = { projects: null, golf: null, details: $('#details'), demo: $('#demo'), activity: $('#activity'), about: $('#about'), help: $('#help') };
  const game = $('#game'), golfer = projects.findIndex(p => p.id === 'square_impact'); // the game is played in this project's scene
  const infi9 = projects.findIndex(p => p.id === 'infi9'); // the demo imitates this project
  const sections = { contributions: $('#contributions'), security: $('#security') };
  // These ids make the links work without JavaScript. With it, readAddress() opens
  // the views, and the browser's own jump would move the scroll position and the focus.
  for (const element of [views.activity, views.about, views.help, views.demo, ...Object.values(sections), ...projects.map(p => p.detail)]) element.removeAttribute('id');

  let selected = 0, shown = 'projects', section = null, openedFromRow = false;
  let demo = null, demoLoading = null, demoFromDetails = false;

  /* ---- choosing a project and a view ---- */

  function pick(index) {
    const hadFocus = list.contains(document.activeElement);
    selected = (index + projects.length) % projects.length;
    const project = projects[selected];
    project.color = getComputedStyle(project.row).getPropertyValue('--c').trim(); // the theme decides
    document.documentElement.style.setProperty('--a', project.color);
    projects.forEach((p, i) => {
      p.row.setAttribute('aria-selected', i === selected);
      p.row.tabIndex = i === selected ? 0 : -1;
      p.about.hidden = p.detail.hidden = i !== selected;
    });
    if (hadFocus) project.row.focus();
    $('#play').hidden = selected !== golfer;
    $('#count').textContent = `${selected + 1} / ${projects.length}`;
    STAGE.pick(project);
  }

  // Changes what is on screen, but not the address. `part` is a section of the view.
  function display(name, index, part = null) {
    const before = shown, view = views[name];
    const hadFocus = (before === 'golf' ? game : views[before])?.contains(document.activeElement);
    if (index !== undefined) pick(index);
    shown = name;
    section = part;
    if (name !== before) {
      if (name === 'details') openedFromRow = list.contains(document.activeElement);
      if (name === 'demo') demoFromDetails = before === 'details';
      for (const [key, element] of Object.entries(views)) if (element) element.hidden = key !== name;
      const current = ['details', 'golf', 'demo'].includes(name) ? 'projects' : name;
      buttons.forEach(b => b.setAttribute('aria-current', b.dataset.view === current));
      stage.classList.toggle('covered', Boolean(view));
      stage.classList.toggle('playing', name === 'golf');
      game.hidden = name !== 'golf';
      STAGE.cover(Boolean(view));
      GOLF[name === 'golf' ? 'start' : 'stop']();
      demo?.stop(); // it always starts over, with every value hidden
      $('.keys').hidden = name === 'demo'; // the demo has its own keys
    }
    const project = projects[selected];
    if (view) {
      const title = (part ? sections[part] : name === 'details' ? project.detail : view).querySelector('h2');
      // Stepping from the list keeps the focus there. Otherwise it goes to the view.
      if (name !== before || hadFocus || index === undefined) title.focus({ preventScroll: true });
      view.scrollTop = 0;
      (part ? title : stage).scrollIntoView();
      if (name === 'demo' && name !== before) startDemo();
    } else if (name === 'golf') {
      $('#ball').focus({ preventScroll: true });
      stage.scrollIntoView();
    } else if (hadFocus) {
      if ((before === 'golf' && selected !== golfer) || (before === 'demo' && selected !== infi9)) project.row.focus();
      else if (before !== 'details') $(`[data-view=${before}]`).focus();
      else if (openedFromRow) project.row.focus();
      else project.about.querySelector('.details').focus();
    }
  }

  /* ---- the infi9 demo, loaded when it is first opened ---- */

  function load(tag, attributes) {
    return new Promise((resolve, reject) => {
      const element = Object.assign(document.createElement(tag), attributes, {
        onload: resolve,
        onerror: () => {
          element.remove();
          reject(new Error('not loaded'));
        },
      });
      document.head.append(element);
    });
  }

  async function startDemo() {
    const view = views.demo, hint = view.querySelector('.hint');
    if (!demo) hint.textContent = 'Loading…';
    try {
      // The script comes last, so that a second try never runs it twice.
      demoLoading ??= load('link', { rel: 'stylesheet', href: view.dataset.style }).then(() => load('script', { src: view.dataset.script }));
      await demoLoading;
      demo = DEMO;
      if (shown === 'demo') demo.start(view, close);
    } catch {
      demoLoading = null; // the next visit tries again
      hint.textContent = 'The demo didn’t load. Close it and try again.';
    }
  }

  /* ---- shareable addresses, such as #infi9/details ---- */

  // An address is only ever looked up here. It is never put into the page.
  const routes = new Map([
    ['activity', ['activity']],
    ['contributions', ['activity', undefined, 'contributions']],
    ['about', ['about']],
    ['help', ['help']],
    ['golf', ['golf', golfer]],
    ['security', ['about', undefined, 'security']],
    ['infi9/demo', ['demo', infi9]],
  ]);
  projects.forEach((p, i) => {
    routes.set(p.id, ['projects', i]);
    routes.set(`${p.id}/details`, ['details', i]);
  });

  function address() {
    const { id } = projects[selected];
    return `#${{ projects: id, details: `${id}/details`, demo: `${id}/demo` }[shown] || section || shown}`;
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
  const home = () => show('projects');
  const close = () => show(shown === 'demo' && demoFromDetails ? 'details' : 'projects');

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
    if (shown !== 'details') home();
    const { about, detail } = projects[selected], open = shown === 'details', place = open ? detail : about;
    copy(place.querySelector('.install'), place.querySelector(open ? 'pre code' : 'code').textContent, open ? 'Select the text above to copy it' : undefined);
  }

  // Shown in the empty command line and read out by screen readers. Always plain text.
  function say(text) {
    input.placeholder = text;
    $('#said').textContent = text;
  }

  function markTheme() {
    document.querySelectorAll('.themes button').forEach(b => b.setAttribute('aria-pressed', b.dataset.run === `theme ${THEME.current()}`));
  }

  function setTheme(wanted) {
    const { names } = THEME;
    const name = wanted ? names.find(n => n.startsWith(wanted)) : names[(names.indexOf(THEME.current()) + 1) % names.length];
    if (!name) return say(`no theme "${wanted}": ${names.join(', ')}`);
    THEME.set(name);
    markTheme();
    pick(selected); // the project's color and the scene follow the theme
    say(`theme: ${name}`);
  }

  /* ---- the command line ---- */

  // When a few letters fit several commands, the first one wins.
  const commands = new Map([
    ['resume', () => { location.href = $('#resume').href; }],
    ['github', () => { location.href = $('#github').href; }],
    ['contributions', () => show(...routes.get('contributions'))],
    ['about', () => show('about')],
    ['security', () => show(...routes.get('security'))],
    ['details', details],
    ['projects', home],
    ['activity', () => show('activity')],
    ['golf', () => show(...routes.get('golf'))],
    ['demo', () => show(...routes.get('infi9/demo'))],
    ['theme', () => setTheme()],
    ['help', () => show('help')],
  ]);
  // Not in Help.
  const hidden = new Map([
    ['oss', commands.get('contributions')],
    ['q', () => { home(); say('no need to quit, stay a while'); }],
    ['sudo', () => say('you already have all the power here')],
    ['fore', () => say('heads up, golf ball coming through!')],
  ]);

  // A whole command wins over the first letters of a project, and those over the first letters of a command.
  function find(q) {
    const [word, ...rest] = q.split(/\s+/);
    if (word === 'theme' && rest.length) return () => setTheme(rest.join(' '));
    if (word === 'sudo') return hidden.get(word);
    const exact = commands.get(q) || hidden.get(q);
    if (exact) return exact;
    const index = projects.findIndex(p => p.id.startsWith(q) || p.name.startsWith(q));
    return index >= 0 ? () => step(index) : commands.get([...commands.keys()].find(name => name.startsWith(q)));
  }

  function run(command) {
    const q = command.trim().replace(/^:/, '').trim().toLowerCase();
    if (!q) return;
    const action = find(q), before = shown;
    input.value = '';
    say(hint);
    $('#said').textContent = '';
    if (!action) return say(`no match for "${q}"`);
    action();
    if (document.activeElement === input) input.blur();
    if (!views[shown] && (before !== shown || input.placeholder === hint)) stage.scrollIntoView({ block: 'nearest' }); // on phones the prompt is far below it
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
  onClick('.view .close, #exit', close);
  onClick('#play', () => show(...routes.get('golf')));
  onClick('.try', () => show(...routes.get('infi9/demo')));
  buttons.forEach(b => b.addEventListener('click', () => show(b.dataset.view)));
  for (const { name } of projects) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'cmd';
    button.dataset.run = name;
    button.textContent = `:${name}`;
    $('.help .names').append(button);
  }
  onClick('[data-run]', e => run(e.currentTarget.dataset.run));
  markTheme();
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
    if (shown === 'demo' && demo && !(onRow && e.key === 'Enter')) return; // the keys belong to the demo
    // Arrows scroll the long views, and aim in the game.
    if (e.key.startsWith('Arrow') && !onRow && shown !== 'projects') return;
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
