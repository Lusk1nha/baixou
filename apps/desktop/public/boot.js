// Applies the saved theme before React mounts. Keep in sync with src/stores/theme.ts.
(function () {
  var pref = 'system';
  try {
    pref = JSON.parse(localStorage.getItem('baixou-theme') || '{}').state?.theme || 'system';
  } catch (e) {}
  var dark =
    pref === 'dark' || (pref === 'system' && matchMedia('(prefers-color-scheme: dark)').matches);
  document.documentElement.classList.toggle('dark', dark);
  try {
    var palette = JSON.parse(localStorage.getItem('baixou-palette') || '{}').state?.palette;
    if (palette && palette !== 'ocean') document.documentElement.dataset.palette = palette;
  } catch (e) {}
})();
