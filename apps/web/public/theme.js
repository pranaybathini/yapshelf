// Applies the reader's saved appearance before the page paints, so there is no flash of the wrong
// colours. Kept as a tiny classic script so the content security policy needs no inline code.
// The workspace stores every preference as JSON under yapshelf.appearance; the website's own
// toggle stores a plain light or dark under yapshelf.theme. Unknown values are ignored.
(function () {
  var root = document.documentElement;
  var pick = function (value, allowed) {
    return typeof value === 'string' && allowed.indexOf(value) !== -1 ? value : undefined;
  };
  try {
    var raw = localStorage.getItem('yapshelf.appearance');
    if (raw) {
      var a = JSON.parse(raw) || {};
      var set = function (name, value) {
        if (value) root.setAttribute(name, value);
      };
      set('data-ys-theme', pick(a.theme, ['paper', 'light', 'midnight', 'sepia']));
      set('data-ys-accent', pick(a.accent, ['neutral', 'blue', 'violet', 'bronze', 'rose']));
      set('data-ys-font', pick(a.font, ['geist', 'serif', 'system']));
      set('data-ys-read-font', pick(a.readFont, ['inter', 'geist', 'system']));
      set('data-ys-density', pick(a.density, ['compact', 'spacious']));
      set('data-ys-code', pick(a.codeStyle, ['outlined', 'dark']));
      return;
    }
    var saved = localStorage.getItem('yapshelf.theme');
    if (saved === 'dark') root.setAttribute('data-ys-theme', 'midnight');
    else if (saved === 'light') root.setAttribute('data-ys-theme', 'paper');
  } catch {
    // Storage can be blocked; the system theme applies.
  }
})();
