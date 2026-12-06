// COFFEE MONITOR フロントエンド（外部ライブラリ依存ゼロ・CSP完全準拠・XSS無害化）
(function () {
  'use strict';

  var FAV_KEY = 'coffeemonitor_favorites';

  // 地方区分（prefCode 1〜47）
  var REGIONS = [
    ['北海道・東北', 1, 7],
    ['関東', 8, 14],
    ['甲信越・北陸', 15, 20],
    ['東海', 21, 24],
    ['近畿', 25, 30],
    ['中国・四国', 31, 39],
    ['九州・沖縄', 40, 47],
  ];

  function readFavs() {
    try {
      var raw = JSON.parse(localStorage.getItem(FAV_KEY) || '[]');
      return Array.isArray(raw) ? raw.filter(function (s) { return typeof s === 'string' && s.length > 0 && s.length < 120; }) : [];
    } catch (_) { return []; }
  }
  function writeFavs(list) {
    try { localStorage.setItem(FAV_KEY, JSON.stringify(list)); } catch (_) {}
  }

  function safeUrl(u) {
    try {
      var parsed = new URL(String(u));
      return (parsed.protocol === 'https:' || parsed.protocol === 'http:') ? parsed.href : '#';
    } catch (_) { return '#'; }
  }

  function fmtCheckDate(iso) {
    if (!iso) return '—';
    var d = new Date(iso);
    if (isNaN(d.getTime())) return '—';
    var y = d.getFullYear();
    var m = String(d.getMonth() + 1).padStart(2, '0');
    var day = String(d.getDate()).padStart(2, '0');
    var hh = String(d.getHours()).padStart(2, '0');
    var mm = String(d.getMinutes()).padStart(2, '0');
    return y + '.' + m + '.' + day + ' ' + hh + ':' + mm;
  }

  function svgIcon(kind, cls) {
    var ns = 'http://www.w3.org/2000/svg';
    var svg = document.createElementNS(ns, 'svg');
    svg.setAttribute('viewBox', '0 0 24 24');
    svg.setAttribute('fill', 'none');
    svg.setAttribute('stroke', 'currentColor');
    svg.setAttribute('stroke-width', '1.75');
    svg.setAttribute('stroke-linecap', 'round');
    svg.setAttribute('stroke-linejoin', 'round');
    svg.setAttribute('aria-hidden', 'true');
    svg.setAttribute('class', cls || 'icon sm');
    var paths = {
      heart: ['M19 14c1.49-1.46 3-3.21 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.76 0-3 .5-4.5 2-1.5-1.5-2.74-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4.05 3 5.5l7 7Z'],
      clock: ['M12 6v6l4 2', 'M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20Z'],
      ext: ['M7 7h10v10', 'M7 17 17 7'],
    }[kind] || [];
    paths.forEach(function (d) {
      var p = document.createElementNS(ns, 'path');
      p.setAttribute('d', d);
      svg.appendChild(p);
    });
    return svg;
  }

  var toastTimer = null;
  function toast(msg) {
    var el = document.querySelector('[data-toast]');
    if (!el) return;
    el.textContent = msg;
    el.classList.add('is-visible');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { el.classList.remove('is-visible'); }, 2200);
  }

  // ─── State ──────────────────────────────────
  var state = {
    shops: [],
    updatedMap: new Map(), // id -> detectedAt
    lastChecked: null,
    favs: readFavs(),
    mode: 'updated', // 'updated' | 'all'
    q: '',
    pref: '',
    plat: '',
    onlyFav: false,
    onlyNagano: false,
  };

  var gridEl = document.getElementById('shop-grid');
  var emptyEl = document.getElementById('empty-state');
  var emptyTitle = document.getElementById('empty-title');
  var emptyDesc = document.getElementById('empty-desc');
  var resultTitle = document.getElementById('result-title');
  var resultCount = document.getElementById('result-count');
  var qInput = document.getElementById('f-q');
  var prefSel = document.getElementById('f-pref');
  var platSel = document.getElementById('f-plat');
  var tabUpdated = document.getElementById('tab-updated');
  var tabAll = document.getElementById('tab-all');
  var favChip = document.getElementById('chip-fav');
  var naganoChip = document.getElementById('chip-nagano');
  var aboutDialog = document.getElementById('about-dialog');
  var scrollBtn = document.getElementById('scroll-top');

  function syncFavBadge() {
    var count = state.favs.length;
    document.querySelectorAll('[data-fav-count]').forEach(function (el) {
      el.textContent = String(count);
      el.hidden = count === 0;
    });
  }

  function toggleFav(id) {
    var idx = state.favs.indexOf(id);
    var added = idx === -1;
    if (added) state.favs.push(id);
    else state.favs.splice(idx, 1);
    writeFavs(state.favs);
    syncFavBadge();
    toast(added ? 'お気に入りに追加しました' : 'お気に入りから外しました');
    render();
  }

  function populateSelects() {
    // 都道府県を地方ごとの optgroup で構築
    var byPref = new Map();
    state.shops.forEach(function (s) {
      if (!byPref.has(s.prefecture)) byPref.set(s.prefecture, { code: s.prefCode || 99, count: 0 });
      byPref.get(s.prefecture).count++;
    });

    prefSel.replaceChildren(new Option('すべての都道府県', ''));
    REGIONS.forEach(function (reg) {
      var group = document.createElement('optgroup');
      group.label = reg[0];
      Array.from(byPref.entries())
        .filter(function (kv) { return kv[1].code >= reg[1] && kv[1].code <= reg[2]; })
        .sort(function (a, b) { return a[1].code - b[1].code; })
        .forEach(function (kv) {
          group.appendChild(new Option(kv[0] + '（' + kv[1].count + '）', kv[0]));
        });
      if (group.children.length) prefSel.appendChild(group);
    });

    // プラットフォーム
    var platCounts = new Map();
    state.shops.forEach(function (s) {
      var p = s.platform || 'その他';
      platCounts.set(p, (platCounts.get(p) || 0) + 1);
    });
    platSel.replaceChildren(new Option('すべてのEC種別', ''));
    Array.from(platCounts.entries())
      .sort(function (a, b) { return b[1] - a[1]; })
      .forEach(function (kv) {
        platSel.appendChild(new Option(kv[0] + '（' + kv[1] + '）', kv[0]));
      });
  }

  function readUrlState() {
    var sp = new URLSearchParams(location.search);
    if (sp.get('mode') === 'all') state.mode = 'all';
    if (sp.get('q')) { state.q = sp.get('q'); state.mode = 'all'; }
    if (sp.get('pref')) { state.pref = sp.get('pref'); state.mode = 'all'; }
    if (sp.get('plat')) { state.plat = sp.get('plat'); state.mode = 'all'; }
    if (sp.get('fav') === '1') { state.onlyFav = true; state.mode = 'all'; }
    qInput.value = state.q;
    prefSel.value = state.pref;
    platSel.value = state.plat;
    state.onlyNagano = state.pref === '長野県';
  }

  function syncUrlState() {
    var sp = new URLSearchParams();
    if (state.mode === 'all') sp.set('mode', 'all');
    if (state.q) sp.set('q', state.q);
    if (state.pref) sp.set('pref', state.pref);
    if (state.plat) sp.set('plat', state.plat);
    if (state.onlyFav) sp.set('fav', '1');
    var qs = sp.toString();
    history.replaceState(null, '', location.pathname + (qs ? '?' + qs : ''));
  }

  function makeCard(shop, favSet) {
    var isUpd = state.updatedMap.has(shop.id);
    var isFav = favSet.has(shop.id);

    var art = document.createElement('article');
    art.className = 'card' + (isUpd ? ' is-updated' : '');

    var top = document.createElement('div');
    top.className = 'card-top';

    var place = document.createElement('span');
    place.className = 'place-tag';
    place.textContent = shop.prefecture || '';
    top.appendChild(place);

    if (shop.platform) {
      var plat = document.createElement('span');
      plat.className = 'plat-tag';
      plat.textContent = shop.platform;
      top.appendChild(plat);
    }

    if (isUpd) {
      var badge = document.createElement('span');
      badge.className = 'badge-upd';
      badge.textContent = 'UPDATED';
      top.appendChild(badge);
    }

    var favBtn = document.createElement('button');
    favBtn.type = 'button';
    favBtn.className = 'fav-btn';
    favBtn.setAttribute('aria-pressed', isFav ? 'true' : 'false');
    favBtn.setAttribute('aria-label', shop.name + ' をお気に入りに追加');
    favBtn.appendChild(svgIcon('heart', 'icon sm'));
    favBtn.addEventListener('click', function () { toggleFav(shop.id); });

    var title = document.createElement('h3');
    title.className = 'card-title';
    title.textContent = shop.name;

    var link = document.createElement('a');
    link.className = 'store-link';
    link.href = safeUrl(shop.url);
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
    var linkTxt = document.createElement('span');
    linkTxt.textContent = 'オンラインストアを開く';
    link.appendChild(linkTxt);
    link.appendChild(svgIcon('ext', 'icon sm'));

    art.appendChild(top);
    art.appendChild(favBtn);
    art.appendChild(title);

    if (isUpd) {
      var timeEl = document.createElement('p');
      timeEl.className = 'card-time';
      timeEl.appendChild(svgIcon('clock', 'icon sm'));
      var tSpan = document.createElement('span');
      tSpan.textContent = '更新検知: ' + fmtCheckDate(state.updatedMap.get(shop.id) || state.lastChecked);
      timeEl.appendChild(tSpan);
      art.appendChild(timeEl);
    }

    art.appendChild(link);
    return art;
  }

  function render() {
    var favSet = new Set(state.favs);
    var q = state.q.trim().toLowerCase();

    tabUpdated.setAttribute('aria-selected', state.mode === 'updated' ? 'true' : 'false');
    tabAll.setAttribute('aria-selected', state.mode === 'all' ? 'true' : 'false');
    favChip.setAttribute('aria-pressed', state.onlyFav ? 'true' : 'false');
    naganoChip.setAttribute('aria-pressed', state.pref === '長野県' ? 'true' : 'false');

    document.querySelectorAll('[data-nav-mode]').forEach(function (b) {
      b.setAttribute('aria-current', b.getAttribute('data-nav-mode') === state.mode ? 'true' : 'false');
    });

    var activeDock = state.onlyFav ? 'fav' : (state.pref === '長野県' ? 'nagano' : state.mode);
    document.querySelectorAll('[data-dock]').forEach(function (b) {
      if (b.getAttribute('data-dock') === activeDock) b.setAttribute('aria-current', 'true');
      else b.removeAttribute('aria-current');
    });

    var list = state.shops.filter(function (s) {
      if (state.mode === 'updated' && !state.updatedMap.has(s.id)) return false;
      if (state.pref && s.prefecture !== state.pref) return false;
      if (state.plat && s.platform !== state.plat) return false;
      if (state.onlyFav && !favSet.has(s.id)) return false;
      if (q) {
        var hay = (s.name + ' ' + (s.prefecture || '') + ' ' + (s.platform || '')).toLowerCase();
        if (hay.indexOf(q) === -1) return false;
      }
      return true;
    });

    // 全店舗モード時は更新があった店舗を先頭に並べ、その後都道府県コード順
    if (state.mode === 'all') {
      list.sort(function (a, b) {
        var ua = state.updatedMap.has(a.id) ? 0 : 1;
        var ub = state.updatedMap.has(b.id) ? 0 : 1;
        if (ua !== ub) return ua - ub;
        return (a.prefCode || 99) - (b.prefCode || 99);
      });
    }

    var headingParts = [];
    if (state.onlyFav) headingParts.push('お気に入り');
    if (state.pref) headingParts.push(state.pref);
    if (state.plat) headingParts.push(state.plat);
    if (q) headingParts.push('「' + state.q.trim() + '」');
    resultTitle.textContent = headingParts.length
      ? headingParts.join(' · ')
      : (state.mode === 'updated' ? '本日更新があったオンラインストア' : '登録ショップ一覧');
    resultCount.textContent = String(list.length);

    var frag = document.createDocumentFragment();
    list.forEach(function (s) { frag.appendChild(makeCard(s, favSet)); });
    gridEl.replaceChildren(frag);

    if (list.length === 0) {
      emptyEl.hidden = false;
      if (state.mode === 'updated' && !q && !state.pref && !state.plat && !state.onlyFav) {
        emptyTitle.textContent = '本日の更新はまだありません';
        emptyDesc.textContent = '毎日お昼12:00頃に全国 ' + state.shops.length + ' 店舗の更新を自動チェックしています。';
      } else {
        emptyTitle.textContent = '条件に一致するショップが見つかりませんでした';
        emptyDesc.textContent = '検索語や都道府県の絞り込みを変更してお試しください。';
      }
    } else {
      emptyEl.hidden = true;
    }

    syncUrlState();
  }

  function resetFilters(switchMode) {
    state.q = '';
    state.pref = '';
    state.plat = '';
    state.onlyFav = false;
    state.onlyNagano = false;
    if (switchMode) state.mode = switchMode;
    qInput.value = '';
    prefSel.value = '';
    platSel.value = '';
    render();
  }

  // ─── Event Wiring ───────────────────────────
  var filterForm = document.querySelector('.filters');
  if (filterForm) filterForm.addEventListener('submit', function (e) { e.preventDefault(); });
  tabUpdated.addEventListener('click', function () { state.mode = 'updated'; render(); });
  tabAll.addEventListener('click', function () { state.mode = 'all'; render(); });

  qInput.addEventListener('input', function () {
    state.q = qInput.value;
    if (state.q.trim() && state.mode === 'updated') state.mode = 'all';
    render();
  });

  prefSel.addEventListener('change', function () {
    state.pref = prefSel.value;
    if (state.pref && state.mode === 'updated') state.mode = 'all';
    render();
  });

  platSel.addEventListener('change', function () {
    state.plat = platSel.value;
    if (state.plat && state.mode === 'updated') state.mode = 'all';
    render();
  });

  favChip.addEventListener('click', function () {
    state.onlyFav = !state.onlyFav;
    if (state.onlyFav) state.mode = 'all';
    render();
  });

  naganoChip.addEventListener('click', function () {
    if (state.pref === '長野県') {
      state.pref = '';
      prefSel.value = '';
    } else {
      state.pref = '長野県';
      prefSel.value = '長野県';
      state.mode = 'all';
    }
    render();
  });

  document.querySelectorAll('[data-reset]').forEach(function (btn) {
    btn.addEventListener('click', function () {
      var targetMode = btn.getAttribute('data-reset') || '';
      resetFilters(targetMode || undefined);
    });
  });

  document.addEventListener('click', function (e) {
    var dockBtn = e.target.closest('[data-dock]');
    if (dockBtn) {
      var kind = dockBtn.getAttribute('data-dock');
      if (kind === 'updated') resetFilters('updated');
      else if (kind === 'all') resetFilters('all');
      else if (kind === 'nagano') {
        resetFilters('all');
        state.pref = '長野県';
        prefSel.value = '長野県';
        render();
      } else if (kind === 'fav') {
        resetFilters('all');
        state.onlyFav = true;
        render();
      }
      document.getElementById('controls').scrollIntoView({ behavior: 'smooth' });
      return;
    }

    var navMode = e.target.closest('[data-nav-mode]');
    if (navMode) {
      e.preventDefault();
      resetFilters(navMode.getAttribute('data-nav-mode'));
      document.body.classList.remove('menu-open');
      document.getElementById('controls').scrollIntoView({ behavior: 'smooth' });
      return;
    }

    var favShortcut = e.target.closest('[data-open-favs]');
    if (favShortcut) {
      e.preventDefault();
      state.mode = 'all';
      state.onlyFav = true;
      render();
      document.getElementById('controls').scrollIntoView({ behavior: 'smooth' });
      return;
    }

    var aboutBtn = e.target.closest('[data-open-about]');
    if (aboutBtn && aboutDialog) {
      e.preventDefault();
      document.body.classList.remove('menu-open');
      if (aboutDialog.showModal) aboutDialog.showModal();
      else aboutDialog.setAttribute('open', '');
      return;
    }

    var themeBtn = e.target.closest('[data-theme-toggle]');
    if (themeBtn) {
      var isDark = document.documentElement.getAttribute('data-theme') === 'dark';
      var next = isDark ? 'light' : 'dark';
      if (next === 'dark') document.documentElement.setAttribute('data-theme', 'dark');
      else document.documentElement.removeAttribute('data-theme');
      try { localStorage.setItem('coffeemap_theme', next); } catch (_) {}
      toast(next === 'dark' ? 'ダークモードに切り替えました' : 'ライトモードに切り替えました');
      return;
    }

    var menuBtn = e.target.closest('[data-menu-toggle]');
    if (menuBtn) {
      var open = document.body.classList.toggle('menu-open');
      menuBtn.setAttribute('aria-expanded', open ? 'true' : 'false');
      return;
    }

    if (document.body.classList.contains('menu-open') && !e.target.closest('.site-header')) {
      document.body.classList.remove('menu-open');
    }
  });

  document.addEventListener('keydown', function (e) {
    if (e.key === '/' && !/^(INPUT|TEXTAREA|SELECT)$/.test((e.target && e.target.tagName) || '')) {
      e.preventDefault();
      qInput.focus();
    }
  });

  window.addEventListener('scroll', function () {
    if (scrollBtn) scrollBtn.hidden = window.scrollY < 360;
  }, { passive: true });

  if (scrollBtn) {
    scrollBtn.addEventListener('click', function () {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    });
  }

  // ─── Load JSON Data ─────────────────────────
  syncFavBadge();

  Promise.all([
    fetch('./data/shops.json').then(function (r) { if (!r.ok) throw new Error('shops'); return r.json(); }),
    fetch('./data/updates.json').then(function (r) { return r.ok ? r.json() : null; }).catch(function () { return null; }),
  ]).then(function (pair) {
    var shopsData = Array.isArray(pair[0]) ? pair[0] : [];
    var updData = pair[1];

    state.shops = shopsData;
    if (updData && Array.isArray(updData.updatedShops)) {
      state.lastChecked = updData.timestamp || null;
      updData.updatedShops.forEach(function (u) {
        if (u && u.id) state.updatedMap.set(u.id, u.detectedAt || updData.timestamp);
      });
    }

    document.querySelectorAll('[data-stat-total]').forEach(function (el) { el.textContent = String(state.shops.length); });
    document.querySelectorAll('[data-stat-updated]').forEach(function (el) { el.textContent = String(state.updatedMap.size); });
    document.querySelectorAll('[data-stat-checked]').forEach(function (el) { el.textContent = fmtCheckDate(state.lastChecked); });

    populateSelects();
    readUrlState();
    render();
  }).catch(function () {
    emptyEl.hidden = false;
    emptyTitle.textContent = 'データの読み込みに失敗しました';
    emptyDesc.textContent = 'しばらく時間をおいてからページを再読み込みしてください。';
  });
})();
