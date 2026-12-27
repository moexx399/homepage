/*
 * A small imitation of infi9 to try in the browser. main.js loads this file when
 * the demo is opened for the first time. Nothing is sent or saved, and all the
 * data below is made up. The names, columns and keys are those of the real
 * program, moexx399/infi9 on GitHub (internal/ui).
 *
 * DEMO.start(view, leave)  begin at the project list, with every value hidden.
 *                          leave() is called when the visitor backs out of it
 * DEMO.stop()              forget everything
 */
const DEMO = (() => {
  /* ---- made-up data: every value says that it is fake ---- */

  const secret = (name, version, tags, comment, age, value, only) => ({ name, version, tags, comment, age, value, only });
  const [dev, staging, prod] = [['Development', 'dev'], ['Staging', 'staging'], ['Production', 'prod']].map(([name, slug]) => ({ name, slug }));

  // {env} becomes the environment, so each one has its own value. `only` lists the environments that have the secret.
  const PROJECTS = [
    { name: 'demo-blog', about: 'A blog about nothing', age: '14d', envs: [dev, prod], secrets: [
      secret('ADMIN_PASSWORD', 2, 'login', 'For the editors', '9d', 'fake-admin-password-{env}'),
      secret('COMMENTS_HOST', 1, '', '', '14d', 'fake-comments-{env}.example.com'),
      secret('DATABASE_PASSWORD', 4, 'database', 'Where the posts are kept', '3d', 'fake-blog-password-{env}'),
    ] },
    { name: 'demo-game', about: 'A game nobody has won', age: '5h', envs: [dev, staging, prod], secrets: [
      secret('CHEAT_CODE', 9, '', 'Testers only', '5h', 'fake-cheat-code', ['dev', 'staging']),
      secret('SCORES_PASSWORD', 3, 'database', 'High scores', '21d', 'fake-scores-password-{env}'),
      secret('SERVER_HOST', 1, '', '', '60d', 'fake-game-{env}.example.com'),
    ] },
    { name: 'demo-shop', about: 'A shop that sells nothing', age: '2d', envs: [dev, staging, prod], secrets: [
      secret('DATABASE_PASSWORD', 3, 'database', 'Orders and customers', '2d', 'fake-shop-password-{env}'),
      secret('DISCOUNT_CODE', 6, '', 'Not a real discount', '6h', 'FAKE-DISCOUNT'),
      secret('EMAIL_SERVER', 1, '', '', '30d', 'fake-mail-{env}.example.com'),
      secret('LOGIN_KEY', 7, 'rotated', 'Signs the login cookies', '11h', 'fake-login-key-{env}'),
      secret('PAYMENT_KEY', 5, 'payments', 'Change it every quarter', '31h', 'fake-payment-key-{env}'),
      secret('TEST_CARD', 2, 'payments', 'Never in prod', '12d', 'not-a-real-card', ['dev', 'staging']),
    ] },
  ];

  const MASK = '••••••••';
  const LOGO = [
    ' _        __ _  ___  ',
    '(_)_ __  / _(_)/ _ \\ ',
    '| | \'_ \\| |_| | (_) |',
    '| | | | |  _| |\\__, |',
    '|_|_| |_|_| |_|  /_/ ',
  ].join('\n');

  // As in infi9: a regular expression in any case, and ! turns it around. What isn't one is
  // looked for as it is, and so is one with many repeats, which could freeze the page.
  function matcher(filter) {
    const inverted = filter.startsWith('!'), wanted = inverted ? filter.slice(1) : filter;
    let found = text => text.toLowerCase().includes(wanted.toLowerCase());
    if (!/\)[*+?{]/.test(wanted) && (wanted.match(/[*+?{]/g) || []).length <= 3) {
      try {
        const pattern = new RegExp(wanted, 'i');
        found = text => pattern.test(text);
      } catch { /* not a regular expression */ }
    }
    return text => !wanted || found(text) !== inverted;
  }

  /* ---- the screens. The last one on the stack is shown ---- */

  let root = null, tools, hint, terminal, said, input, leave;
  let stack = [], typing = false;
  const top = () => stack.at(-1);

  const projects = () => ({
    title: 'Projects',
    crumb: 'projects',
    hint: 'Choose a project, then Open.',
    columns: ['NAME', 'ENVS', 'DESCRIPTION', 'AGE'],
    rows: () => PROJECTS.map(p => ({ key: p.name, cells: [p.name, String(p.envs.length), p.about, p.age], open: () => push(environments(p)) })),
    actions: [{ key: 'Enter', name: 'Open', run: open }],
  });

  const environments = project => ({
    title: 'Environments',
    scope: project.name,
    crumb: project.name,
    project,
    hint: 'The same secrets, once for testing and once for real use. Choose one, then Secrets.',
    columns: ['NAME', 'SLUG'],
    rows: () => project.envs.map(e => ({ key: e.slug, cells: [e.name, e.slug], open: () => push(secrets(project, e.slug)) })),
    actions: [{ key: 'Enter', name: 'Secrets', run: open }],
  });

  function secrets(project, env, filter = '') {
    const revealed = new Set(), scope = `${env}:/`;
    const screen = {
      title: 'Secrets',
      scope,
      crumb: scope,
      project,
      env,
      filter,
      hint: 'Choose a secret, then Reveal.',
      columns: ['NAME', 'VALUE', 'VER', 'TAGS', 'COMMENT', 'AGE'],
      rows: () => project.secrets.filter(s => !s.only || s.only.includes(env)).map(s => {
        const shown = revealed.has(s.name);
        return { key: s.name, shown, cells: [s.name, shown ? valueOf(s, env) : MASK, String(s.version), s.tags, s.comment, s.age], open: () => push(describe(project, env, s)) };
      }),
      actions: [
        { key: 'x', name: 'Reveal', run: () => {
          const row = selected();
          if (!row) return;
          if (!revealed.delete(row.key)) revealed.add(row.key);
          drawRows();
          say(revealed.has(row.key) ? `${row.key}: ${selected()?.cells[1] ?? 'revealed'}` : `${row.key} hidden`);
        } },
        { key: 'd', name: 'Describe', run: open },
        ...project.envs.map((e, i) => ({ key: String(i + 1), name: e.slug, pressed: e.slug === env, run: () => {
          if (e.slug === env) return;
          stack[stack.length - 1] = secrets(project, e.slug, top().filter);
          draw();
          say(`Secrets in ${e.slug}: ${count()}`);
        } })),
      ],
    };
    return screen;
  }

  function describe(project, env, s) {
    const screen = {
      title: 'Describe',
      scope: `${env}:/${s.name}`,
      crumb: 'describe',
      project,
      env,
      shown: false,
      hint: 'More about one secret. The value stays hidden here too, until you choose Reveal.',
      fields: () => [
        ['Name', s.name],
        ['Value', screen.shown ? valueOf(s, env) : MASK],
        ['Project', project.name],
        ['Environment', env],
        ['Path', '/'],
        ['Type', 'shared'],
        ['Version', String(s.version)],
        ...(s.comment ? [['Comment', s.comment]] : []),
        ...(s.tags ? [['Tags', s.tags]] : []),
        ['Last changed by', 'user demo@example.com'],
      ],
      actions: [{ key: 'x', name: 'Reveal', run: () => {
        screen.shown = !screen.shown;
        drawFields();
        say(screen.shown ? valueOf(s, env) : 'Value hidden');
      } }],
    };
    return screen;
  }

  const valueOf = (s, env) => s.value.replace('{env}', env);

  /* ---- moving around ---- */

  function visible() {
    const screen = top(), matches = matcher(screen.filter || '');
    return screen.rows ? screen.rows().filter(row => matches(row.cells.join(' '))) : [];
  }

  const selected = () => visible().find(row => row.key === top().selected);
  const open = () => selected()?.open();

  function count() {
    const all = top().rows().length;
    return top().filter ? `${visible().length}/${all}` : String(all);
  }

  function push(screen) {
    stack.push(screen);
    enter();
  }

  function backTo(length) {
    if (length < 1) return leave();
    stack.length = length;
    enter();
  }

  function back() {
    if (typing || top().filter) return clearFilter();
    backTo(stack.length - 1);
  }

  function enter() {
    typing = false;
    draw();
    focusScreen();
    root.scrollTop = 0;
    root.scrollIntoView();
  }

  function startFilter() {
    if (!top().rows) return;
    typing = true;
    drawTools();
    input.focus();
    input.select();
  }

  function stopFilter() {
    typing = false;
    drawTools();
    focusScreen();
    say(`${top().title}: ${count()}`);
  }

  function clearFilter() {
    top().filter = '';
    drawRows();
    stopFilter();
  }

  function select(key) {
    top().selected = key;
    mark();
  }

  function move(to) {
    const rows = visible(), at = rows.findIndex(row => row.key === top().selected);
    if (!rows.length) return;
    select(rows[Math.max(0, Math.min(rows.length - 1, to(at, rows.length)))].key);
    focusScreen(false);
  }

  /* ---- drawing: only ever as text, never as HTML ---- */

  function make(tag, className = '', ...children) {
    const element = document.createElement(tag);
    if (className) element.className = className;
    element.append(...children);
    return element;
  }

  // `at` finds the element again after a new drawing, to keep the focus on it.
  function button(className, at, run, ...children) {
    const element = make('button', className, ...children);
    element.type = 'button';
    element.dataset.at = at;
    element.addEventListener('click', run);
    return element;
  }

  function hiddenHint(text) {
    const element = make('span', '', text);
    element.setAttribute('aria-hidden', true);
    return element;
  }

  function say(text) {
    said.textContent = text;
  }

  function keepFocus(change) {
    const at = root.contains(document.activeElement) && document.activeElement.dataset.at;
    change();
    if (at && !root.contains(document.activeElement)) {
      const same = [...root.querySelectorAll('[data-at]')].find(e => e.dataset.at === at);
      if (same) same.focus({ preventScroll: true });
      else focusScreen();
    }
  }

  function focusScreen(still = true) {
    const target = terminal.querySelector('tbody [aria-current=true]') || terminal.querySelector('.title');
    target.focus({ preventScroll: still });
    if (!still) target.scrollIntoView({ block: 'nearest' });
  }

  function draw() {
    keepFocus(() => {
      drawTools();
      drawTerminal();
    });
  }

  function drawTools() {
    const action = ({ key, label = key.toLowerCase(), name, pressed, run }) => {
      const shortcut = make('kbd', '', label), element = button('cmd', `do ${key}`, run, shortcut, make('span', '', name));
      shortcut.setAttribute('aria-hidden', true);
      if (pressed !== undefined) element.setAttribute('aria-pressed', pressed);
      return element;
    };
    if (typing) {
      input = make('input');
      Object.assign(input, { value: top().filter || '', maxLength: 40, autocomplete: 'off', autocapitalize: 'off', spellcheck: false, enterKeyHint: 'done' });
      input.setAttribute('aria-label', 'Filter');
      input.addEventListener('input', () => {
        top().filter = input.value;
        drawRows();
        root.scrollIntoView(); // keeps the rows above a phone's keyboard
        say(count());
      });
      tools.replaceChildren(make('label', 'filter', hiddenHint('/'), input),
        action({ key: 'Enter', name: 'Done', run: stopFilter }), action({ key: 'Escape', label: 'esc', name: 'Clear', run: clearFilter }));
      return;
    }
    tools.replaceChildren(...top().actions.map(action),
      ...(top().rows ? [action({ key: '/', name: 'Filter', run: startFilter })] : []),
      action({ key: 'Escape', label: 'esc', name: top().filter ? 'Clear filter' : 'Back', run: back }));
    mark();
  }

  function drawTerminal() {
    const screen = top(), title = make('div', 'title');
    title.tabIndex = -1;
    hint.textContent = screen.hint;

    const context = make('dl', 'context');
    for (const [label, value] of [['Context', 'demo'], ['Host', 'infisical.example.com'], ['Org', 'Demo Company'],
      ['Project', screen.project ? screen.project.name + (screen.env ? ` / ${screen.env}` : '') : 'n/a']]) {
      context.append(make('div', '', make('dt', '', `${label}:`), make('dd', '', value)));
    }
    const logo = make('pre', 'logo', LOGO);
    logo.setAttribute('aria-hidden', true);

    const box = make('div', 'box', title);
    if (screen.rows) {
      const table = make('table', screen.title.toLowerCase(), make('thead', '', make('tr', '', ...screen.columns.map(name => {
        const cell = make('th', name.toLowerCase(), name);
        cell.scope = 'col';
        return cell;
      }))), make('tbody'));
      title.id = 'demo-screen';
      table.setAttribute('aria-labelledby', title.id);
      table.tBodies[0].addEventListener('click', e => {
        const row = e.target.closest('tr');
        select(row.dataset.key);
        if (typing) stopFilter();
        row.querySelector('button').focus({ preventScroll: true });
      });
      table.tBodies[0].addEventListener('dblclick', open);
      box.append(table);
    } else {
      box.append(make('dl', 'fields'));
    }

    const crumbs = make('nav', 'crumbs', ...stack.map((s, i) => {
      const crumb = button('', `crumb ${i}`, () => backTo(i + 1), hiddenHint('<'), s.crumb, hiddenHint('>'));
      if (i === stack.length - 1) crumb.setAttribute('aria-current', true);
      return crumb;
    }));
    crumbs.setAttribute('aria-label', 'Path in the demo');
    terminal.replaceChildren(make('div', 'head', context, logo), box, crumbs);
    if (screen.rows) drawRows();
    else drawFields();
  }

  function drawTitle() {
    const { title, scope, rows, filter } = top();
    terminal.querySelector('.title').replaceChildren(title, ...(scope ? [make('span', 'scope', `(${scope})`)] : []),
      ...(rows ? [make('span', '', `[${count()}]`)] : []), ...(filter ? [make('span', 'filtered', ` </${filter}>`)] : []));
  }

  // The dots mean nothing when read aloud.
  const value = (text, shown) => (shown ? [text] : [hiddenHint(MASK), make('span', 'vh', 'hidden')]);

  function drawRows() {
    const screen = top(), rows = visible();
    // As in infi9, the cursor stays on its row if that is still there.
    if (!rows.some(row => row.key === screen.selected)) screen.selected = rows[0]?.key;
    keepFocus(() => {
      terminal.querySelector('tbody').replaceChildren(...rows.map(row => {
        const tr = make('tr', row.shown ? 'shown' : '', ...row.cells.map((text, i) => {
          const name = screen.columns[i].toLowerCase();
          return make('td', name, ...(i === 0 ? [button('', `row ${row.key}`, () => {}, text)] : name === 'value' ? value(text, row.shown) : [text]));
        }));
        tr.dataset.key = row.key;
        return tr;
      }));
      mark();
    });
    hint.textContent = rows.length ? screen.hint : 'Nothing matches this filter.';
    drawTitle();
  }

  function drawFields() {
    const screen = top();
    terminal.querySelector('.fields').replaceChildren(...screen.fields().map(([label, text]) =>
      make('div', '', make('dt', '', `${label}:`), make('dd', label === 'Value' && screen.shown ? 'shown' : '', ...(label === 'Value' ? value(text, screen.shown) : [text])))));
    drawTitle();
    mark();
  }

  // The cursor, and what the Reveal button does now.
  function mark() {
    const screen = top();
    for (const tr of terminal.querySelectorAll('tbody tr')) {
      const current = tr.dataset.key === screen.selected, name = tr.querySelector('button');
      tr.classList.toggle('selected', current);
      name.setAttribute('aria-current', current);
      name.tabIndex = current ? 0 : -1;
    }
    const reveal = [...tools.children].find(e => e.dataset.at === 'do x');
    if (reveal) reveal.lastElementChild.textContent = (screen.rows ? selected()?.shown : screen.shown) ? 'Hide' : 'Reveal';
  }

  /* ---- keys ---- */

  const MOVES = new Map([
    ['j', at => at + 1],
    ['ArrowDown', at => at + 1],
    ['k', at => at - 1],
    ['ArrowUp', at => at - 1],
    ['g', () => 0],
    ['Home', () => 0],
    ['G', (at, length) => length - 1],
    ['End', (at, length) => length - 1],
  ]);

  function onKey(e) {
    if (e.isComposing || e.metaKey || e.ctrlKey || e.altKey) return;
    let run;
    if (typing && e.target === input) {
      run = { Enter: stopFilter, Escape: clearFilter }[e.key];
    } else if (e.target.closest('input') || (e.key === 'Enter' && e.target.closest('a, button') && !e.target.closest('tbody'))) {
      return; // the page's command line, and buttons and links, keep their own keys
    } else if (MOVES.has(e.key)) {
      if (top().rows) run = () => move(MOVES.get(e.key));
    } else if (!e.repeat) {
      run = e.key === 'Escape' ? back : e.key === '/' ? startFilter : e.key === 'Enter' && top().rows ? open : top().actions.find(a => a.key === e.key)?.run;
    }
    if (!run) return;
    e.preventDefault();
    run();
  }

  /* ---- opening and closing ---- */

  function start(view, onLeave) {
    stop();
    root = view;
    leave = onLeave;
    [tools, hint, terminal, said] = ['.tools', '.hint', '.terminal', '.vh'].map(name => root.querySelector(name));
    const focused = root.contains(document.activeElement) || document.activeElement === document.body;
    stack = [projects()];
    draw();
    if (focused) focusScreen();
    root.scrollIntoView(); // it was empty until now, so the page may have scrolled past it
    addEventListener('keydown', onKey);
  }

  function stop() {
    if (!root) return;
    removeEventListener('keydown', onKey);
    for (const part of [tools, hint, terminal, said]) part.replaceChildren();
    stack = [];
    typing = false;
    root = null;
  }

  return { start, stop, matcher, PROJECTS };
})();
