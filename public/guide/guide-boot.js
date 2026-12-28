/* iMoments Setup Guide — early theme/language bootstrap (CSP-safe external script) */
/* Set theme + language before first paint (no flash) */
(function () {
  var d = document.documentElement;
  var s = {};
  try { s = JSON.parse(localStorage.getItem('imoments-guide-v1') || '{}') || {}; } catch (e) {}
  var q = null;
  try { q = new URLSearchParams(location.search); } catch (e) {}
  var theme = (q && q.get('theme')) || s.theme || ((window.matchMedia && matchMedia('(prefers-color-scheme: light)').matches) ? 'light' : 'dark');
  if (theme !== 'light' && theme !== 'dark') theme = 'dark';
  var lang = (q && q.get('lang')) || s.lang || (((navigator.language || 'en').toLowerCase().indexOf('fa') === 0) ? 'fa' : 'en');
  if (lang !== 'fa' && lang !== 'en') lang = 'en';
  d.dataset.theme = theme;
  d.dataset.lang = lang;
  d.lang = lang;
  d.dir = lang === 'fa' ? 'rtl' : 'ltr';
})();
