// 初期描画前のテーマ適用（フラッシュ防止）
(function () {
  try {
    var saved = localStorage.getItem('coffeemap_theme');
    var dark = saved ? saved === 'dark' : (window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches);
    if (dark) document.documentElement.setAttribute('data-theme', 'dark');
  } catch (_) {}
})();
