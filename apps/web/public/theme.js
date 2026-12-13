// Applies the reader's saved theme before the page paints, so there is no flash of the wrong
// colours. Kept as a tiny classic script so the content security policy needs no inline code.
(function () {
  try {
    var saved = localStorage.getItem('yapshelf.theme');
    if (saved === 'light' || saved === 'dark') document.documentElement.setAttribute('data-ys-theme', saved);
  } catch {
    // Storage can be blocked; the system theme applies.
  }
})();
