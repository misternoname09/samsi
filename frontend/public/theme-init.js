(function () {
  try {
    var saved = localStorage.getItem('samsi-theme');
    var dark = saved ? saved === 'dark' : window.matchMedia('(prefers-color-scheme: dark)').matches;
    document.documentElement.classList.toggle('dark', dark);
  } catch {
    /* localStorage indisponible : thème clair */
  }
})();
