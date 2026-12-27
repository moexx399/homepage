/*
 * The color themes. This runs before the page is drawn, so a remembered theme
 * never flashes. The colors themselves are in site.css.
 *
 * THEME.names      all themes, the default first
 * THEME.current()  the name of the theme on screen
 * THEME.set(name)  switch, and remember it if the browser allows that
 */
const THEME = (() => {
  // Each theme's background, for the browser's own bars. The same as --bg in site.css.
  const themes = new Map([
    ['night', '#0c0f14'],
    ['amber', '#140d04'],
    ['ocean', '#071827'],
    ['paper', '#f6f2e7'],
  ]);
  const names = [...themes.keys()], root = document.documentElement;

  function apply(name) {
    root.dataset.theme = name;
    document.querySelector('meta[name="theme-color"]').content = themes.get(name);
  }

  function set(name) {
    if (!themes.has(name)) return;
    apply(name);
    try {
      localStorage.setItem('theme', name);
    } catch { /* storage is blocked: the theme lasts until the page is closed */ }
  }

  let saved = null;
  try {
    saved = localStorage.getItem('theme');
  } catch { /* storage is blocked */ }
  apply(themes.has(saved) ? saved : names[0]);

  return { names, current: () => root.dataset.theme, set };
})();
