// Applies the reader's saved appearance before the page paints, so there is no flash of the wrong
// colours. Kept as a tiny classic script so the content security policy needs no inline code.
// The website and the workspace share one key, yapshelf.appearance. Unknown values are ignored.
(function () {
  var root = document.documentElement;
  try {
    var saved = JSON.parse(localStorage.getItem('yapshelf.appearance')) || {};
    var set = function (name, value, allowed) {
      if (allowed.indexOf(value) !== -1) root.setAttribute(name, value);
    };
    set('data-ys-theme', saved.theme, ['paper', 'light', 'midnight', 'sepia']);
    set('data-ys-accent', saved.accent, ['neutral', 'blue', 'violet', 'bronze', 'rose']);
    set('data-ys-font', saved.font, ['inter', 'geist', 'serif', 'system']);
    set('data-ys-read-font', saved.readFont, ['figtree', 'inter', 'geist', 'system']);
    set('data-ys-density', saved.density, ['compact', 'spacious']);
    set('data-ys-code', saved.codeStyle, ['outlined', 'dark']);
  } catch {
    // Storage can be blocked; the theme of the device applies.
  }
})();
