/* クワガタ管理(読み取り専用 第1段階)
 * - データは Apps Script の窓口(POST)から読む。シートは変更しない。
 * - 窓口の URL と Password は、最初に一度だけ入力して、この端末に保存する。
 */
(function () {
  'use strict';

  var CFG = window.KUWAGATA_CONFIG || {};
  var LS = { url: 'kw.url', user: 'kw.user', key: 'kw.key', theme: 'kw.theme', cache: 'kw.cache', recent: 'kw.recent', undo: 'kw.undo' };

  /* ---------- 保存 ---------- */
  var store = {
    get: function (k) { try { return localStorage.getItem(k); } catch (e) { return null; } },
    set: function (k, v) { try { localStorage.setItem(k, v); } catch (e) { /* 容量不足などは無視 */ } },
    del: function (k) { try { localStorage.removeItem(k); } catch (e) { /* 無視 */ } }
  };

  /* ---------- 小道具 ---------- */
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function str(v) { return v == null ? '' : String(v).trim(); }
  function num(v) {
    if (v === '' || v == null) return null;
    var n = Number(v);
    return isFinite(n) ? n : null;
  }
  function pick(row, name) {
    if (name in row) return row[name];
    for (var k in row) { if (k.indexOf(name + '(') === 0) return row[k]; }
    return '';
  }
  function parseDate(s) {
    var m = /^(\d{4})\/(\d{1,2})\/(\d{1,2})/.exec(str(s));
    return m ? new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3])) : null;
  }
  function daysSince(s) {
    var d = parseDate(s);
    if (!d) return null;
    var t = new Date(); t = new Date(t.getFullYear(), t.getMonth(), t.getDate());
    return Math.round((t - d) / 86400000);
  }
  function shortDate(s) {
    var d = parseDate(s);
    if (!d) return str(s) || '—';
    var mm = ('0' + (d.getMonth() + 1)).slice(-2), dd = ('0' + d.getDate()).slice(-2);
    return d.getFullYear() === new Date().getFullYear() ? mm + '/' + dd : String(d.getFullYear()).slice(-2) + '/' + mm + '/' + dd;
  }
  function g1(n) { return n == null ? '—' : (Math.round(n * 10) / 10).toFixed(1); }
  function link(path, id) { return '#/' + path + '/' + encodeURIComponent(id); }

  var I = {
    scan: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 8V5a1 1 0 0 1 1-1h3M16 4h3a1 1 0 0 1 1 1v3M20 16v3a1 1 0 0 1-1 1h-3M8 20H5a1 1 0 0 1-1-1v-3"/><path d="M8 12h8"/></svg>',
    sun: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="12" r="4"/><path d="M12 3v2M12 19v2M3 12h2M19 12h2M5.6 5.6 7 7M17 17l1.4 1.4M5.6 18.4 7 17M17 7l1.4-1.4"/></svg>',
    moon: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 14.5A8 8 0 0 1 9.5 4 8 8 0 1 0 20 14.5Z"/></svg>',
    refresh: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 12a8 8 0 1 1-2.3-5.7M20 4v4h-4"/></svg>',
    back: '<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M15 5l-7 7 7 7"/></svg>',
    chev: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" style="color:var(--muted)"><path d="M9 5l7 7-7 7"/></svg>',
    down: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" style="color:var(--muted)"><path d="M6 9l6 6 6-6"/></svg>',
    home: '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 11 12 4l8 7v8.5a.5.5 0 0 1-.5.5H15v-6H9v6H4.5a.5.5 0 0 1-.5-.5V11Z"/></svg>',
    list: '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M8 6h12M8 12h12M8 18h12M4 6h.01M4 12h.01M4 18h.01"/></svg>',
    temp: '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M14 14.5V5a2 2 0 0 0-4 0v9.5a4 4 0 1 0 4 0Z"/></svg>',
    user: '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="8" r="3.5"/><path d="M5 20c.8-3.5 3.5-5.5 7-5.5s6.2 2 7 5.5"/></svg>',
    bug: '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><ellipse cx="12" cy="14.5" rx="5" ry="6"/><path d="M9 8.5 6 3.5M15 8.5l3-5M7 13l-3 1M17 13l3 1M7.5 17.5 5 20M16.5 17.5 19 20"/></svg>',
    branch: '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="5" r="2.2"/><circle cx="6" cy="19" r="2.2"/><circle cx="18" cy="19" r="2.2"/><path d="M12 7.2v4.3M12 11.5H6.5a.5.5 0 0 0-.5.5v4.8M12 11.5h5.5a.5.5 0 0 1 .5.5v4.8"/></svg>',
    plus: '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 8v8M8 12h8"/></svg>',
    check: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7"/></svg>',
    egg: '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3c3.6 0 6 5 6 9.5A6 6 0 0 1 12 19a6 6 0 0 1-6-6.5C6 8 8.4 3 12 3Z"/><path d="M9.5 13.5c.3 1.3 1.2 2.2 2.5 2.5"/></svg>'
  };

  /* ---------- テーマ ---------- */
  function applyTheme() {
    var mode = store.get(LS.theme) || 'auto';
    var light = mode === 'light' ||
      (mode === 'auto' && window.matchMedia && window.matchMedia('(prefers-color-scheme: light)').matches);
    document.documentElement.setAttribute('data-theme', light ? 'light' : 'dark');
  }
  applyTheme();
  if (window.matchMedia) {
    var mq = window.matchMedia('(prefers-color-scheme: light)');
    if (mq.addEventListener) mq.addEventListener('change', applyTheme);
  }

  /* ---------- データ ---------- */
  var S = {
    data: null,            // 整えたデータ
    status: 'idle',        // idle | loading | ok | offline | error | nokey
    updatedAt: null,       // 最終更新(Date)
    fromCache: false,
    loginError: '',
    errorText: '',
    sel: [],               // 記録のために選んだ幼虫 ID
    reqId: null            // 二重送信を防ぐ番号
  };
  var F = { tab: 'larva', sp: '', place: '', astate: '', sort: 'id', asort: 'id', q: '', ended: false, select: false }; // 一覧の絞り込み

  function prepare(d) {
    var st = d.settings || {};
    var spName = {};
    (st.species || []).forEach(function (s) { spName[s.code] = s.name; });

    var larvae = (d.larvae || []).map(function (r) {
      return {
        id: str(pick(r, 'ID')), sp: str(r['種']), line: str(r['ライン']), setId: str(r['セットID']),
        split: str(r['割出日']), pm: num(r['親♂ mm']), pf: num(r['親♀ mm']), gen: str(r['累代']),
        place: str(r['現在の場所']), state: str(r['状態']), bottle: str(pick(r, '現在のボトル')),
        weight: num(pick(r, '最新体重 g')), lastEx: str(pick(r, '最終交換日')),
        eclosion: str(r['羽化日']), sex: str(r['性別']), esize: num(r['羽化サイズ mm']), note: str(r['備考'])
      };
    }).filter(function (l) { return l.id; });

    var ex = {};
    (d.exchanges || []).forEach(function (r) {
      var id = str(r['幼虫ID']);
      if (!id) return;
      (ex[id] = ex[id] || []).push({
        date: str(r['日付']), n: num(r['回(0=割出時)']), medium: str(r['菌糸']), cc: num(r['容量 cc']),
        weight: num(r['体重 g']), place: str(r['場所']), note: str(r['備考']), row: num(r['_row'])
      });
    });
    Object.keys(ex).forEach(function (k) {
      ex[k].sort(function (a, b) { return a.date < b.date ? -1 : a.date > b.date ? 1 : (a.n || 0) - (b.n || 0); });
    });

    // 置き場所ログ(日付・幼虫ID・置き場所・備考)。_row は窓口(Apps Script のバージョン8以降)から付く(なければ「直す」は出さない)
    var moves = {};
    (d.moves || []).forEach(function (r) {
      var id = str(r['幼虫ID']);
      if (!id) return;
      (moves[id] = moves[id] || []).push({ date: str(r['日付']), place: str(r['置き場所']), note: str(r['備考']), row: num(r['_row']) });
    });
    Object.keys(moves).forEach(function (k) {
      moves[k].sort(function (a, b) { return a.date < b.date ? -1 : a.date > b.date ? 1 : (a.row || 0) - (b.row || 0); });
    });

    larvae.forEach(function (l) {
      var rows = ex[l.id] || [];
      var withExchange = rows.filter(function (x) { return (x.n || 0) >= 1; });
      var last = l.lastEx || (withExchange.length ? withExchange[withExchange.length - 1].date : '') || l.split;
      l.refDate = last;
      l.days = daysSince(last);
      if (l.weight == null) {
        for (var i = rows.length - 1; i >= 0; i--) { if (rows[i].weight != null) { l.weight = rows[i].weight; break; } }
      }
    });

    var adults = (d.adults || []).map(function (r) {
      return {
        id: str(pick(r, '親ID')), sp: str(r['種']), sex: str(r['性別']), line: str(r['血統コード']),
        source: str(r['入手元']), got: str(r['入手日']), size: num(r['サイズ mm']), gen: str(r['累代']),
        state: str(r['状態']), note: str(r['備考']), from: str(r['元の幼虫ID']),
        origin: str(r['産地']), bname: str(r['血統'])
      };
    }).filter(function (a) { return a.id; });

    var sets = (d.sets || []).map(function (r) {
      return {
        id: str(pick(r, 'セットID')), sp: str(r['種']), m: str(r['♂親ID']), f: str(r['♀親ID']),
        lineIdea: str(pick(r, 'ライン案')), setDate: str(r['セット日']), split: str(r['割出日']),
        count: num(r['幼虫数']), note: str(r['備考'])
      };
    }).filter(function (s) { return s.id; });

    var lines = (d.lines || []).map(function (r) {
      return { code: str(r['ライン記号']), sp: str(r['種']), desc: str(r['内容']), note: str(r['備考']) };
    }).filter(function (l) { return l.code; });

    return { raw: st, spName: spName, larvae: larvae, ex: ex, moves: moves, adults: adults, sets: sets, lines: lines,
      alerts: st.alerts || { enabled: null, intervalHours: null, thresholds: [] },
      places: st.places || [], generatedAt: d.generatedAt || '', digest: d.digest || null, splitWait: st.splitWait || null,
      temps: d.temps || null };
  }

  // 日付「2026/12/07」→ 入力欄の「2026-12-07」
  function dateInput(s) {
    var m = /^(\d{4})\/(\d{1,2})\/(\d{1,2})/.exec(str(s));
    return m ? m[1] + '-' + ('0' + m[2]).slice(-2) + '-' + ('0' + m[3]).slice(-2) : '';
  }
  // 選択肢の一覧に、いまの値がなければ先頭に足す(設定から消えた値でも、いまの値を残して見せる)
  function withCur(list, cur) {
    list = list || [];
    if (cur == null || cur === '') return list;
    return list.some(function (x) { return String(x) === String(cur); }) ? list : [cur].concat(list);
  }
  function findRow(kind, id, row) {
    var src = (kind === 'ex' ? S.data.ex : S.data.moves)[id] || [];
    return src.filter(function (r) { return r.row != null && r.row === Number(row); })[0];
  }

  function spLabel(code) { return (S.data && S.data.spName[code]) || code || '—'; }

  // 前回の交換日(なければ割出日)から、交換の目安の日数がたったか。日数は、窓口の目安(種の行 → 全種の行)、なければ config.js
  function exchangeDays(sp) {
    var sw = (S.data && S.data.splitWait) || {};
    var r = sw.bySp && sw.bySp[sp], a = sw.all;
    return (r && r.ex) || (a && a.ex) || CFG.EXCHANGE_ALERT_DAYS || 90;
  }
  function isDue(l) {
    var d = parseDate(l.refDate);
    if (!d) return false;
    var t = new Date(); t = new Date(t.getFullYear(), t.getMonth(), t.getDate());
    var age = Math.round((t - new Date(d.getFullYear(), d.getMonth(), d.getDate())) / 86400000);
    return age >= exchangeDays(l.sp);
  }

  function isActiveLarva(l) { return (CFG.ACTIVE_LARVA_STATES || []).indexOf(l.state) >= 0; }

  function load() {
    var url = endpointUrl(), key = store.get(LS.key);
    if (!url || !key) { S.status = 'nokey'; render(); return Promise.resolve(); }
    S.status = S.data ? S.status : 'loading';
    render();
    // 電波が切れたときに、読み込みが終わらないまま止まらないよう、30秒で打ち切る
    var ac = (typeof AbortController !== 'undefined') ? new AbortController() : null;
    var timer = ac ? setTimeout(function () { try { ac.abort(); } catch (e) {} }, 30000) : null;
    return fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({ user: store.get(LS.user) || '', key: key, action: 'read' }),
      signal: ac ? ac.signal : undefined
    }).then(function (r) { if (timer) clearTimeout(timer); return r.json(); }).then(function (d) {
      if (!d || !d.ok) {
        if (d && d.error === 'unauthorized') {
          store.del(LS.key); store.del(LS.cache);
          S.data = null; S.status = 'nokey'; S.loginError = 'ID か Password が違います。もう一度入れてください。';
        } else {
          S.status = S.data ? 'offline' : 'error'; S.errorText = '窓口がエラーを返しました。';
        }
        return;
      }
      S.data = prepare(d); S.updatedAt = new Date(); S.status = 'ok'; S.fromCache = false;
      store.set(LS.cache, JSON.stringify({ t: Date.now(), d: d }));
    }).catch(function () {
      S.status = S.data ? 'offline' : 'error';
      S.errorText = '読み込めませんでした。電波のある所でもう一度試してください。';
    }).then(render);
  }

  function loadCache() {
    var raw = store.get(LS.cache);
    if (!raw) return;
    try {
      var c = JSON.parse(raw);
      S.data = prepare(c.d); S.updatedAt = new Date(c.t); S.fromCache = true; S.status = 'offline';
    } catch (e) { store.del(LS.cache); }
  }

  /* ---------- 共通の部品 ---------- */
  function nav(active) {
    function a(path, label, icon, key) {
      return '<a href="#/' + path + '"' + (active === key ? ' aria-current="page"' : '') + '>' + icon + label + '</a>';
    }
    return '<nav class="nav" aria-label="メニュー"><div class="nav-inner">' +
      a('', 'ホーム', I.home, 'home') + a('list', '一覧', I.list, 'list') + a('rec', '記録', I.plus, 'rec') +
      a('temp', '温度', I.temp, 'temp') + a('settings', '設定', I.user, 'settings') +
      '</div></nav>';
  }
  function notice() {
    if (S.status === 'offline' && S.data) {
      return '<p class="small muted">' + (S.fromCache ? '保存してあるデータを表示しています' : '読み込めなかったので、前回のデータを表示しています') +
        '(最終更新 ' + esc(fmtTime(S.updatedAt)) + ')</p>';
    }
    return '';
  }
  function fmtTime(d) {
    if (!d) return '—';
    var p = function (n) { return ('0' + n).slice(-2); };
    return p(d.getMonth() + 1) + '/' + p(d.getDate()) + ' ' + p(d.getHours()) + ':' + p(d.getMinutes());
  }
  function scanBtn() {
    return '<button class="icon-btn" data-act="goscan" aria-label="QR を読む">' + I.scan + '</button>';
  }
  function refreshBtn() {
    return '<button class="icon-btn" data-act="refresh" aria-label="読み込み直す">' + I.refresh + '</button>';
  }
  function backBar(href, label) {
    return '<div class="topbar"><a class="back" href="' + href + '" aria-label="戻る">' + I.back + '</a><span class="crumb">' + esc(label) + '</span></div>';
  }
  function kv(pairs) {
    return '<div class="kv">' + pairs.filter(Boolean).map(function (p) {
      return '<div' + (p[2] ? ' class="full"' : '') + '><div class="k">' + esc(p[0]) + '</div><div class="v">' + (p[3] ? (p[1] || '—') : esc(p[1] || '—')) + '</div></div>';
    }).join('') + '</div>';
  }

  /* 窓口の URL: 端末に入れた値を優先。なければ config.js の既定値(Password だけ入れればよい) */
  function endpointUrl() { return store.get(LS.url) || CFG.DEFAULT_URL || ''; }

  /* ---------- 画面: 初回の接続 ---------- */
  function viewLogin() {
    var url = store.get(LS.url) || '';
    return '<main class="screen no-nav">' +
      '<div class="head"><div><span class="sub">はじめに</span><h1>ログイン</h1></div></div>' +
      '<p class="muted">ID と Password を入れてください。' + (CFG.DEFAULT_URL ? '' : '窓口の URL も必要です。') + 'この iPhone にだけ保存されます。</p>' +
      (S.loginError ? '<p class="error" role="alert">' + esc(S.loginError) + '</p>' : '') +
      '<form class="form" data-form="login" autocomplete="off">' +
      (CFG.DEFAULT_URL
        ? '<details class="muted"><summary>窓口の URL を変える</summary><label>窓口の URL(「/exec」で終わる)<input name="url" type="url" inputmode="url" autocapitalize="off" autocorrect="off" spellcheck="false" placeholder="空のままなら、いつもの窓口" value="' + esc(url) + '"></label></details>'
        : '<label>窓口の URL(「/exec」で終わる)<input name="url" type="url" inputmode="url" autocapitalize="off" autocorrect="off" spellcheck="false" placeholder="https://script.google.com/macros/s/…/exec" value="' + esc(url) + '" required></label>') +
      '<label>ID<input name="user" type="text" inputmode="text" autocapitalize="off" autocorrect="off" spellcheck="false" autocomplete="off" maxlength="30" value="' + esc(store.get(LS.user) || '') + '" required></label>' +
      '<label>Password<input name="key" type="password" autocapitalize="off" autocorrect="off" spellcheck="false" autocomplete="off" required></label>' +
      '<button class="btn primary block" type="submit">ログイン</button>' +
      '</form></main>';
  }

  /* ---------- 画面: ホーム ---------- */
  /* 温度ログ(窓口の temps)。latest = {t: 時刻(ms), area1, area2, cellar}、recent = [[時刻(ms), エリア1, エリア2, エリア3], ...](直近24時間) */
  var TEMP_KEY = { 'エリア1': 'area1', 'エリア2': 'area2', 'エリア3': 'cellar' };
  var TEMP_COL = { 'エリア1': 1, 'エリア2': 2, 'エリア3': 3 };
  function tempLatest() { var T = S.data && S.data.temps; return T && T.latest ? T.latest : null; }
  // 15分ごとの記録が、40分以上ないときは「止まっている」と見なす
  // 「止まっている」かは、アプリが読み込んだ時刻を基準に見る(読み込みが古いだけで警告を出さない)
  function tempStale() { var L = tempLatest(); var ref = S.updatedAt ? S.updatedAt.getTime() : Date.now(); return !L || (ref - L.t) > 40 * 60000; }
  function tempStats(place) {
    var T = S.data && S.data.temps, c = TEMP_COL[place];
    if (!T || !T.recent || !c) return null;
    var v = T.recent.map(function (r) { return r[c]; }).filter(function (x) { return x != null; });
    if (!v.length) return null;
    var sum = v.reduce(function (p, q) { return p + q; }, 0);
    return { min: Math.min.apply(null, v), max: Math.max.apply(null, v), avg: sum / v.length, n: v.length };
  }
  function tempRange(place) {
    var th = (S.data && S.data.alerts.thresholds) || [];
    for (var i = 0; i < th.length; i++) if (th[i].place === place) return th[i];
    return null;
  }
  function tempTiles(compact) {
    var th = (S.data && S.data.alerts.thresholds) || [];
    var names = th.length ? th.map(function (t) { return t.place; }) : ['エリア1', 'エリア2', 'エリア3'];
    var L = tempLatest(), stale = tempStale();
    return '<div class="temp-grid">' + names.map(function (n) {
      var k = TEMP_KEY[n], v = (L && k) ? L[k] : null, note = '';
      if (v == null) note = L ? '読めていません' : '未接続';
      else if (stale) note = '古い値';
      else {
        var r = tempRange(n);
        if (r && ((r.upper != null && v > r.upper) || (r.lower != null && v < r.lower))) note = '範囲外';
      }
      return '<div class="temp-tile"><span class="name">' + esc(n) + '</span><span class="val">' + (v == null ? '—' : g1(v)) + '<small>°C</small></span>' +
        (compact && !note ? '' : '<span class="small' + (note === '範囲外' ? '' : ' muted') + '"' + (note === '範囲外' ? ' style="color:var(--alert);font-weight:700"' : '') + '>' + esc(note) + '</span>') + '</div>';
    }).join('') + '</div>';
  }
  function tempSub() {
    var L = tempLatest();
    if (!L) return 'センサー未接続';
    return (tempStale() ? '温度の更新が止まっています(最後 ' : '温度 ') + fmtTime(new Date(L.t)) + (tempStale() ? ')' : ' 更新');
  }

  /* ホームの「今日のまとめ」。割出待ちは、セット日から割出目安(月数)たってから「要対応」にする(アプリ側で数える) */
  // 割出の目安(日数)。窓口が返す設定(splitWait)があればそれを、なければ config.js の値を使う。種ごとの行が無ければ「全種」の行
  function splitDays(sp) {
    var sw = (S.data && S.data.splitWait) || {};
    var row = (sw.bySp && sw.bySp[sp]) || sw.all || {};
    return { due: row.due || CFG.SPLIT_DUE_DAYS || 45, late: row.late || CFG.SPLIT_LATE_DAYS || 60 };
  }
  // セット日から目安の日数がたったか。days = 「要対応」になるまで(0以下 = 要対応)、late = 遅れ(60日超)
  function splitDue(set) {
    var d = parseDate(set.setDate);
    if (!d || set.split) return null;
    var t = new Date(); t = new Date(t.getFullYear(), t.getMonth(), t.getDate());
    var age = Math.round((t - new Date(d.getFullYear(), d.getMonth(), d.getDate())) / 86400000);
    var w = splitDays(set.sp);
    return { due: new Date(d.getFullYear(), d.getMonth(), d.getDate() + w.due), days: w.due - age, late: age > w.late, age: age };
  }
  function digestCard(g) {
    var D = S.data;
    var act = D.larvae.filter(isActiveLarva);
    var dueL = act.filter(isDue).length;
    var dueS = [], planS = [];
    D.sets.forEach(function (x) {
      var r = splitDue(x);
      if (!r) return;
      (r.days <= 0 ? dueS : planS).push({ id: x.id, days: r.days, due: r.due, late: r.late });
    });
    planS.sort(function (a, b) { return a.days - b.days; });
    var todo = dueL + dueS.length;
    var w = (g && g.week) || {};
    var slow = (g && g.slow) || [];
    var parts = [];
    if (dueL) parts.push('交換の目安 ' + dueL + ' 頭');
    if (dueS.length) parts.push('割出 ' + dueS.length + ' セット' + (dueS.some(function (x) { return x.late; }) ? '(遅れあり)' : ''));
    var title = todo ? parts.join(' · ') : 'いま急ぎの作業はありません';
    var chips = ['要対応 ' + todo + ' 件', '今週の交換 ' + (w.exchanges || 0) + ' 件'];
    if (slow.length) chips.push('体重が増えていない ' + slow.length + ' 頭');
    var plan = planS.slice(0, 3).map(function (p) {
      return '<div class="small muted" style="margin-top:6px">予定 · ' + esc(p.id) + ' の割出 ' + (p.due.getMonth() + 1) + '/' + p.due.getDate() + ' ごろ(あと約 ' + p.days + ' 日)</div>';
    }).join('');
    return '<section class="card' + (todo ? ' accent' : '') + '"><div class="small muted">今日のまとめ</div>' +
      '<div style="font-weight:700;margin-top:4px">' + esc(title) + '</div>' +
      '<div class="chips" style="margin-top:10px">' + chips.map(function (t) { return '<span class="chip">' + esc(t) + '</span>'; }).join('') + '</div>' +
      plan + '</section>';
  }

  function viewHome() {
    var D = S.data;
    var act = D.larvae.filter(isActiveLarva);
    var adultsOk = D.adults.filter(function (a) { return (CFG.ACTIVE_ADULT_STATES || []).indexOf(a.state) >= 0; });
    var due = act.filter(isDue);
    var oldest = act.filter(function (l) { return l.days != null; }).sort(function (a, b) { return b.days - a.days; })[0];

    var dueByLine = {};
    due.forEach(function (l) { dueByLine[l.line || '—'] = (dueByLine[l.line || '—'] || 0) + 1; });
    var dueText = Object.keys(dueByLine).map(function (k) { return k + ' ' + dueByLine[k] + '頭'; }).join(' · ');

    var dueCard = due.length
      ? '<a class="card accent row-link" href="#/list"><div><div class="small muted">次の交換目安</div><div style="font-weight:700">' + esc(dueText) +
        ' <span class="muted" style="font-weight:400">· 前回から目安の日数以上</span></div></div><span style="display:flex;align-items:center;gap:6px"><span class="badge teal">要判断</span>' + I.chev + '</span></a>'
      : '<a class="card row-link" href="#/list"><div><div class="small muted">次の交換目安</div><div style="font-weight:700">目安に達した個体はありません' +
        (oldest ? ' <span class="muted" style="font-weight:400">· 最長 ' + oldest.days + ' 日</span>' : '') + '</div></div>' + I.chev + '</a>';

    var now = new Date();
    var dateText = (now.getMonth() + 1) + '月' + now.getDate() + '日 ' + '日月火水木金土'.charAt(now.getDay()) + '曜';

    var lineSample = D.lines.slice(0, 3).map(function (l) { return l.code; }).join(' · ') + (D.lines.length > 3 ? ' ほか' : '');
    var newestSet = D.sets.slice().sort(function (a, b) { return a.setDate < b.setDate ? 1 : a.setDate > b.setDate ? -1 : (a.id < b.id ? 1 : -1); })[0];
    var lastSet = newestSet ? newestSet.id : '—';
    var waiting = D.sets.filter(function (x) { var r = splitDue(x); return r && r.days <= 0; }).length;

    return '<main class="screen">' +
      '<div class="head"><div><span class="sub">' + esc(dateText) + ' · ' + esc(tempSub()) + '</span><h1>クワガタ管理</h1></div>' + '<div class="headbtns">' + scanBtn() + refreshBtn() + '</div>' + '</div>' +
      notice() + digestCard(D.digest) +
      '<div><div class="section-title"><b>いまの温度</b><span class="small muted">' + (tempLatest() ? esc(fmtTime(new Date(tempLatest().t))) : 'センサー接続後に表示') + '</span></div>' + tempTiles(true) + '</div>' +
      dueCard +
      '<div class="tiles">' +
      '<a class="tile wide" href="#/list" data-act="tab" data-v="larva"><div class="top"><span class="ico">' + I.bug + '</span><span class="num">' + (act.length + adultsOk.length) + '</span></div><div><div class="label">個体</div><div class="small muted">成虫 ' + adultsOk.length + ' · 幼虫 ' + act.length + '</div></div></a>' +
      '<a class="tile" href="#/lines"><div class="top"><span class="ico">' + I.branch + '</span><span class="num">' + D.lines.length + '</span></div><div><div class="label">ライン</div><div class="small muted">' + esc(lineSample || '—') + '</div></div></a>' +
      '<a class="tile" href="#/list" data-act="tab" data-v="set"><div class="top"><span class="ico">' + I.egg + '</span><span class="num">' + D.sets.length + '</span></div><div><div class="label">産卵</div><div class="small muted">最新 ' + esc(lastSet) + (waiting ? ' · 割出待ち ' + waiting : '') + '</div></div></a>' +
      '</div>' +
      '</main>' + nav('home');
  }

  /* ---------- 画面: ライン ---------- */
  function viewLines() {
    var D = S.data;
    var rows = D.lines.slice().sort(function (a, b) { return a.sp !== b.sp ? (spLabel(a.sp) < spLabel(b.sp) ? -1 : 1) : (a.code < b.code ? -1 : 1); });
    var bySp = {};
    rows.forEach(function (ln) { (bySp[ln.sp] = bySp[ln.sp] || []).push(ln); });
    var body = Object.keys(bySp).map(function (sp) {
      return '<div class="group"><h2>' + esc(spLabel(sp)) + '</h2><div class="rows">' + bySp[sp].map(function (ln) {
        var n = D.larvae.filter(function (l) { return l.line === ln.code && isActiveLarva(l); }).length;
        var ns = D.sets.filter(function (x) { return x.lineIdea === ln.code; }).length;
        /* 内容と備考は、別の行にして折り返す */
        var meta = [ln.desc, ln.note].filter(Boolean).map(function (t) { return '<span class="small muted" style="display:block">' + esc(t) + '</span>'; }).join('');
        return '<button data-act="line" data-v="' + esc(ln.code) + '"><span><b>' + esc(ln.code) + '</b>' + meta + '</span>' +
          '<span style="display:flex;align-items:center;gap:6px"><span class="muted small">幼虫 ' + n + ' · セット ' + ns + '</span>' + I.chev + '</span></button>';
      }).join('') + '</div></div>';
    }).join('');
    return '<main class="screen no-nav">' + backBar('#/', 'ライン') + notice() +
      '<div><h1 style="font-size:24px">ライン</h1><span class="sub">' + D.lines.length + ' 件 · 押すと、そのラインの幼虫が出ます</span></div>' +
      (body || '<p class="small muted">ラインがありません。</p>') + '</main>';
  }

  /* ---------- 画面: 一覧 ---------- */
  function filteredLarvae() {
    var D = S.data, q = F.q.toLowerCase();
    var rows = D.larvae.filter(function (l) {
      if (!F.ended && !isActiveLarva(l)) return false;
      if (F.place && l.place !== F.place) return false;
      if (F.sp && l.sp !== F.sp) return false;
      if (q && (l.id + ' ' + l.line + ' ' + l.note + ' ' + l.place).toLowerCase().indexOf(q) < 0) return false;
      return true;
    });
    if (F.sort === 'id') rows.sort(function (a, b) { return a.id < b.id ? -1 : 1; });
    else if (F.sort === 'sp') rows.sort(function (a, b) { var x = spLabel(a.sp), y = spLabel(b.sp); return x !== y ? (x < y ? -1 : 1) : (a.id < b.id ? -1 : 1); });
    else if (F.sort === 'weight') rows.sort(function (a, b) { return (b.weight || -1) - (a.weight || -1); });
    else rows.sort(function (a, b) { return (b.days == null ? -1 : b.days) - (a.days == null ? -1 : a.days); });
    return rows;
  }

  function larvaRow(l) {
    var due = isActiveLarva(l) && isDue(l);
    var meta = [l.bottle, l.place, l.refDate ? '前回 ' + shortDate(l.refDate) + (l.days != null ? ' (' + l.days + '日)' : '') : ''].filter(Boolean).join(' · ');
    return '<a class="item" href="' + link('larva', l.id) + '"><div class="main"><span class="id">' + esc(l.id) + '</span><span class="meta">' + esc(meta || l.state) + '</span></div>' +
      '<div class="side"><span class="big">' + (l.weight != null ? g1(l.weight) + ' g' : '—') + '</span>' +
      (due ? '<span class="badge">交換目安</span>' : (isActiveLarva(l) ? '' : '<span class="badge teal">' + esc(l.state) + '</span>')) + '</div></a>';
  }
  function larvaRowSel(l) {
    if (!isActiveLarva(l)) return larvaRow(l);
    var on = S.sel.indexOf(l.id) >= 0;
    var meta = [l.bottle, l.place, l.refDate ? '前回 ' + shortDate(l.refDate) + (l.days != null ? ' (' + l.days + '日)' : '') : ''].filter(Boolean).join(' · ');
    return '<button type="button" class="item selectable" data-act="toggle" data-v="' + esc(l.id) + '" aria-pressed="' + on + '"><span class="check" aria-hidden="true">' + (on ? I.check : '') + '</span>' +
      '<div class="main"><span class="id">' + esc(l.id) + '</span><span class="meta">' + esc(meta || l.state) + '</span></div>' +
      '<div class="side"><span class="big">' + (l.weight != null ? g1(l.weight) + ' g' : '—') + '</span>' + (isDue(l) ? '<span class="badge">交換目安</span>' : '') + '</div></button>';
  }
  function barHtml() {
    var n = S.sel.length, d = n ? '' : ' disabled';
    return '<div class="actionbar"><div class="ab-inner"><div class="ab-top"><span><b>' + n + '</b> 頭を選択中</span><span class="ab-links">' +
      '<button type="button" data-act="selall">表示中をすべて選ぶ</button>' + (n ? '<button type="button" data-act="selclear">解除</button>' : '') +
      '<button type="button" data-act="selmode">閉じる</button></span></div>' +
      '<div class="ab-btns"><button type="button" class="btn primary" data-act="go" data-v="exchange"' + d + '>交換</button>' +
      '<button type="button" class="btn" data-act="go" data-v="move"' + d + '>置き場所</button></div></div></div>';
  }
  function refreshSelectUI() {
    var box = document.getElementById('list-results'), bar = document.getElementById('bar-slot');
    if (box) box.innerHTML = listResults();
    if (bar) bar.innerHTML = barHtml();
  }
  function adultRow(a) {
    var meta = [spLabel(a.sp), a.gen, a.source].filter(Boolean).join(' · ');
    return '<a class="item" href="' + link('adult', a.id) + '"><div class="main"><span class="id">' + esc(a.id) + '</span><span class="meta">' + esc(meta) + '</span></div>' +
      '<div class="side"><span class="big">' + (a.size != null ? g1(a.size) + ' mm' : '—') + '</span>' + (a.state && a.state !== '生存' ? (a.state === '親種' ? '<span class="badge teal">親種</span>' : '<span class="badge" style="border-color:var(--line);color:var(--muted)">' + esc(a.state) + '</span>') : '') + '</div></a>';
  }
  function setRow(s) {
    var meta = [s.m + ' × ' + s.f, s.lineIdea ? 'ライン案 ' + s.lineIdea : '', s.setDate ? 'セット ' + shortDate(s.setDate) : ''].filter(Boolean).join(' · ');
    return '<a class="item" href="' + link('set', s.id) + '"><div class="main"><span class="id">' + esc(s.id) + '</span><span class="meta">' + esc(meta) + '</span></div>' +
      '<div class="side"><span class="big">' + (s.count != null ? s.count + '頭' : '—') + '</span></div></a>';
  }

  function listResults() {
    var D = S.data, q = F.q.toLowerCase(), rows;
    if (F.tab === 'adult') {
      rows = D.adults.filter(function (a) { return (!F.astate || a.state === F.astate) && (!F.sp || a.sp === F.sp) && (!q || (a.id + ' ' + a.line + ' ' + a.note).toLowerCase().indexOf(q) >= 0); })
        .sort(function (a, b) {
          if (F.asort === 'sp') { var x = spLabel(a.sp), y = spLabel(b.sp); if (x !== y) return x < y ? -1 : 1; }
          else if (F.asort === 'size') { var d = (b.size == null ? -1 : b.size) - (a.size == null ? -1 : a.size); if (d) return d; }
          return a.id < b.id ? -1 : 1;
        });
      return rows.length ? '<div class="list">' + rows.map(adultRow).join('') + '</div>' : '<p class="empty">該当する成虫はありません。</p>';
    }
    if (F.tab === 'set') {
      rows = D.sets.filter(function (s) { return (!F.sp || s.sp === F.sp) && (!q || (s.id + ' ' + s.lineIdea + ' ' + s.m + ' ' + s.f + ' ' + s.note).toLowerCase().indexOf(q) >= 0); })
        .sort(function (a, b) { return a.id < b.id ? -1 : 1; });
      return rows.length ? '<div class="list">' + rows.map(setRow).join('') + '</div>' : '<p class="empty">該当する産卵セットはありません。</p>';
    }
    rows = filteredLarvae();
    return '<p class="small muted" style="margin-bottom:8px">' + rows.length + ' 頭</p>' +
      (rows.length ? '<div class="list">' + rows.map(F.select ? larvaRowSel : larvaRow).join('') + '</div>' : '<p class="empty">該当する幼虫はいません。</p>');
  }

  function viewList() {
    var D = S.data;
    var counts = {};
    D.larvae.forEach(function (l) { if ((F.ended || isActiveLarva(l)) && (!F.sp || l.sp === F.sp)) counts[l.place] = (counts[l.place] || 0) + 1; });
    var total = Object.keys(counts).reduce(function (s, k) { return s + counts[k]; }, 0);
    var tabBtn = function (v, label) { return '<button data-act="tab" data-v="' + v + '" aria-pressed="' + (F.tab === v) + '">' + label + '</button>'; };
    var pills = '';
    if (F.tab === 'larva') {
      var places = D.places.slice();
      Object.keys(counts).forEach(function (p) { if (p && places.indexOf(p) < 0) places.push(p); });
      pills = '<div class="pills" role="group" aria-label="置き場所で絞り込み">' +
        '<button class="pill" data-act="place" data-v="" aria-pressed="' + (!F.place) + '">すべて<span class="n">' + total + '</span></button>' +
        places.filter(function (p) { return counts[p]; }).map(function (p) {
          return '<button class="pill" data-act="place" data-v="' + esc(p) + '" aria-pressed="' + (F.place === p) + '">' + esc(p) + '<span class="n">' + counts[p] + '</span></button>';
        }).join('') + '</div>';
    }
    if (F.tab === 'adult') {
      var ac = {};
      var adultsSp = D.adults.filter(function (a) { return !F.sp || a.sp === F.sp; });
      adultsSp.forEach(function (a) { ac[a.state] = (ac[a.state] || 0) + 1; });
      var order = (D.raw.adultStates || []).slice();
      Object.keys(ac).forEach(function (k) { if (k && order.indexOf(k) < 0) order.push(k); });
      pills = '<div class="pills" role="group" aria-label="状態で絞り込み">' +
        '<button class="pill" data-act="astate" data-v="" aria-pressed="' + (!F.astate) + '">すべて<span class="n">' + adultsSp.length + '</span></button>' +
        order.filter(function (k) { return ac[k]; }).map(function (k) {
          return '<button class="pill" data-act="astate" data-v="' + esc(k) + '" aria-pressed="' + (F.astate === k) + '">' + esc(k) + '<span class="n">' + ac[k] + '</span></button>';
        }).join('') + '</div>';
    }
    var spItems = (D.raw.species || []).map(function (x) { return x.code; });
    D.larvae.concat(D.adults, D.sets).forEach(function (x) { if (x.sp && spItems.indexOf(x.sp) < 0) spItems.push(x.sp); });
    var spPool = F.tab === 'adult' ? D.adults : F.tab === 'set' ? D.sets : D.larvae.filter(function (l) { return F.ended || isActiveLarva(l); });
    var spPills = spItems.length > 1 ? '<div class="pills" role="group" aria-label="種で絞り込み">' +
      '<button class="pill" data-act="sp" data-v="" aria-pressed="' + (!F.sp) + '">すべての種<span class="n">' + spPool.length + '</span></button>' +
      spItems.map(function (c) {
        var n = spPool.filter(function (x) { return x.sp === c; }).length;
        return n || F.sp === c ? '<button class="pill" data-act="sp" data-v="' + esc(c) + '" aria-pressed="' + (F.sp === c) + '">' + esc(spLabel(c)) + '<span class="n">' + n + '</span></button>' : '';
      }).join('') + '</div>' : '';
    var tools = '<div class="tools"><input class="field" type="search" data-input="q" placeholder="IDやラインで探す" value="' + esc(F.q) + '" aria-label="検索" autocapitalize="off">' +
      (F.tab === 'larva'
        ? '<select class="field" data-change="sort" aria-label="並べ替え" style="flex:0 0 auto;width:auto"><option value="old"' + (F.sort === 'old' ? ' selected' : '') + '>前回交換が古い順</option><option value="id"' + (F.sort === 'id' ? ' selected' : '') + '>ID順</option><option value="weight"' + (F.sort === 'weight' ? ' selected' : '') + '>体重が重い順</option></select>'
        : F.tab === 'adult'
        ? '<select class="field" data-change="sort" aria-label="並べ替え" style="flex:0 0 auto;width:auto"><option value="id"' + (F.asort === 'id' ? ' selected' : '') + '>ID順</option><option value="size"' + (F.asort === 'size' ? ' selected' : '') + '>サイズが大きい順</option></select>'
        : '') + '</div>' +
      (F.tab === 'larva' ? '<div class="pills"><button class="pill" data-act="ended" aria-pressed="' + F.ended + '">死亡・羽化・譲渡も表示</button><button class="pill" data-act="selmode" aria-pressed="' + F.select + '">選んで記録</button></div>' : '');

    var selOn = F.select && F.tab === 'larva';
    return '<main class="screen' + (selOn ? ' has-bar' : '') + '">' +
      '<div class="head"><div><h1>一覧</h1><span class="sub">幼虫 ' + D.larvae.filter(isActiveLarva).length + ' / 成虫 ' + D.adults.length + ' / 産卵セット ' + D.sets.length + '</span></div>' + '<div class="headbtns">' + scanBtn() + refreshBtn() + '</div>' + '</div>' +
      notice() +
      '<div class="seg" role="group" aria-label="種類">' + tabBtn('larva', '幼虫') + tabBtn('adult', '成虫') + tabBtn('set', '産卵セット') + '</div>' +
      spPills + pills + tools +
      '<div id="list-results">' + listResults() + '</div>' +
      '</main>' + (selOn ? '<div id="bar-slot">' + barHtml() + '</div>' : nav('list'));
  }

  /* ---------- 画面: 幼虫詳細 ---------- */
  function weightChart(rows) {
    var pts = rows.filter(function (r) { return r.weight != null && parseDate(r.date); })
      .map(function (r) { return { t: parseDate(r.date).getTime(), w: r.weight, date: r.date }; });
    if (!pts.length) return '<p class="small muted">体重の記録はまだありません。</p>';
    var W = 318, H = 78, padX = 14, top = 16, base = 62;
    var minT = pts[0].t, maxT = pts[pts.length - 1].t;
    var maxW = Math.max.apply(null, pts.map(function (p) { return p.w; })) * 1.12 || 1;
    var x = function (t) { return maxT === minT ? W / 2 : padX + (t - minT) / (maxT - minT) * (W - padX * 2); };
    var y = function (w) { return base - (w / maxW) * (base - top); };
    var line = pts.length > 1 ? '<polyline points="' + pts.map(function (p) { return x(p.t).toFixed(1) + ',' + y(p.w).toFixed(1); }).join(' ') + '" fill="none" stroke="var(--teal)" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"/>' : '';
    var dots = pts.map(function (p) {
      return '<circle cx="' + x(p.t).toFixed(1) + '" cy="' + y(p.w).toFixed(1) + '" r="4.5" fill="var(--teal)"/>' +
        '<text x="' + x(p.t).toFixed(1) + '" y="' + (y(p.w) - 8).toFixed(1) + '" text-anchor="middle" font-size="11" font-weight="700" fill="var(--text)">' + g1(p.w) + '</text>';
    }).join('');
    var first = pts[0], last = pts[pts.length - 1];
    var labels = '<text x="' + padX + '" y="' + (H - 1) + '" font-size="10" fill="var(--muted)">' + esc(shortDate(first.date)) + '</text>' +
      (pts.length > 1 ? '<text x="' + (W - padX) + '" y="' + (H - 1) + '" text-anchor="end" font-size="10" fill="var(--muted)">' + esc(shortDate(last.date)) + '</text>' : '');
    var label = '体重の推移。' + pts.map(function (p) { return shortDate(p.date) + ' ' + g1(p.w) + 'グラム'; }).join('、');
    return '<svg viewBox="0 0 ' + W + ' ' + H + '" width="100%" height="' + H + '" role="img" aria-label="' + esc(label) + '"><line x1="' + padX + '" y1="' + base + '" x2="' + (W - padX) + '" y2="' + base + '" stroke="var(--line)"/>' + line + dots + labels + '</svg>';
  }

  /* 幼虫の「血統・産地」は、ラインシートの「内容」。成虫は、成虫シートの「血統」「産地」の列 */
  function lineDesc(D, code) {
    var hit = (D.lines || []).filter(function (x) { return x.code === code; })[0];
    return hit ? hit.desc : '';
  }

  function viewLarva(id) {
    var D = S.data;
    var l = D.larvae.filter(function (x) { return x.id === id; })[0];
    if (!l) return notFound(id, 'list');
    var rows = D.ex[l.id] || [];
    var latest = null, prev = null;
    rows.forEach(function (r) { if (r.weight != null) { prev = latest; latest = r; } });
    var diff = latest && prev ? latest.weight - prev.weight : null;
    var qa = isActiveLarva(l) ? '<div class="qa"><button type="button" class="btn" data-act="quick" data-v="exchange" data-id="' + esc(l.id) + '">交換</button>' +
      '<button type="button" class="btn" data-act="quick" data-v="move" data-id="' + esc(l.id) + '">置き場所</button></div>' : '';
    var chips = [spLabel(l.sp), l.state, l.place].filter(Boolean).map(function (c) { return '<span class="chip">' + esc(c) + '</span>'; }).join('');

    var canEditEx = rows.some(function (r) { return r.row != null; });
    var logRows = rows.map(function (r) {
      var sub = r.n === 0 ? '割出' : (r.n != null ? r.n + '回目' : (r.weight != null ? '体重のみ' : ''));
      var bottle = [r.medium, r.cc != null ? r.cc + 'cc' : ''].filter(Boolean).join(' ');
      var ed = canEditEx ? '<td class="ed">' + (r.row != null ? '<a class="editlink" href="#/edit/ex/' + encodeURIComponent(l.id) + '/' + r.row + '" aria-label="' + esc(shortDate(r.date)) + ' の記録を直す">直す</a>' : '') + '</td>' : '';
      return '<tr><td class="d">' + esc(shortDate(r.date)) + '</td><td><span>' + esc(bottle || '—') + '</span><span class="s">' + esc(sub) + (r.note ? ' · ' + esc(r.note) : '') + '</span></td><td class="w">' + (r.weight != null ? g1(r.weight) + ' g' : '—') + '</td>' + ed + '</tr>';
    }).join('');
    var mvs = (D.moves[l.id] || []).slice().reverse();
    var canEditMv = mvs.some(function (r) { return r.row != null; });
    var mvCard = mvs.length ? '<section class="card"><div class="section-title"><b>置き場所の履歴</b><span class="small muted">いま ' + esc(l.place || '—') + '</span></div>' +
      '<table class="logtable"><thead><tr><th>日付</th><th>置き場所</th>' + (canEditMv ? '<th></th>' : '') + '</tr></thead><tbody>' + mvs.map(function (r) {
        return '<tr><td class="d">' + esc(shortDate(r.date)) + '</td><td><span>' + esc(r.place || '—') + '</span>' + (r.note ? '<span class="s">' + esc(r.note) + '</span>' : '') + '</td>' +
          (canEditMv ? '<td class="ed">' + (r.row != null ? '<a class="editlink" href="#/edit/mv/' + encodeURIComponent(l.id) + '/' + r.row + '" aria-label="' + esc(shortDate(r.date)) + ' の置き場所を直す">直す</a>' : '') + '</td>' : '') + '</tr>';
      }).join('') + '</tbody></table></section>' : '';

    var setLink = l.setId ? '<a href="' + link('set', l.setId) + '" style="text-decoration:underline">' + esc(l.setId) + '</a>' : '';
    var lstates = (D.raw.larvaStates || []).filter(function (x) { return x !== '羽化'; });
    var stateForm = l.state === '羽化' ? '' :
      '<form class="card form" data-form="lstate" data-id="' + esc(l.id) + '" autocomplete="off" novalidate>' +
      '<div class="section-title"><b>状態</b><span class="small muted">死亡・譲渡にすると、一覧から外れます</span></div>' +
      lab('状態を選ぶ', sel('state', lstates.indexOf(l.state) >= 0 ? lstates : lstates.concat([l.state]), l.state, '', ' required'), '羽化にするときは、下の「羽化した → 成虫として登録」から。') +
      '<p class="error form-error" role="alert" hidden></p>' +
      '<button class="btn block" type="submit" data-label="状態を変える">状態を変える</button></form>';
    var info = kv([
      ['種別 / 学名', spLabel(l.sp), true],
      lineDesc(D, l.line) ? ['詳細', lineDesc(D, l.line), true] : null,
      ['ライン', l.line], ['累代', l.gen],
      ['割出日', l.split], ['産卵セット', setLink, false, true],
      ['親サイズ', (l.pm != null || l.pf != null) ? '♂ ' + (l.pm != null ? g1(l.pm) : '—') + ' mm / ♀ ' + (l.pf != null ? g1(l.pf) : '—') + ' mm' : '', true],
      l.eclosion ? ['羽化日', l.eclosion] : null, l.sex ? ['性別', l.sex] : null, l.esize != null ? ['羽化サイズ', g1(l.esize) + ' mm'] : null,
      l.note ? ['備考', l.note, true] : null
    ]);

    return '<main class="screen no-nav">' +
      backBar('#/list', '幼虫') + notice() +
      '<div><h1 class="id-title">' + esc(l.id) + '</h1><div class="chips" style="margin-top:8px">' + chips + '</div></div>' +
      qa + '<details class="card" open><summary>個体情報' + I.down + '</summary>' + info + '</details>' +
      '<section class="card"><div class="small muted">いまの置き場所</div><div style="font-size:16px;font-weight:700">' + esc(l.place || '—') + '</div>' +
      '<div style="border-top:1px solid var(--line);margin-top:10px;padding-top:10px"><div class="small muted">積算温度</div>' + accumHtml(l.id) + '</div></section>' +
      '<section class="card"><div class="section-title"><b>体重の推移</b><span class="small muted">' + (latest ? '最新 <b style="color:var(--text)">' + g1(latest.weight) + ' g</b>' + (diff != null ? ' · 前回比 <b style="color:var(--text)">' + (diff >= 0 ? '+' : '') + g1(diff) + ' g</b>' : '') : '') + '</span></div>' + weightChart(rows) + '</section>' +
      '<section class="card"><div class="section-title"><b>交換ログ</b><span class="small muted">現在 ' + esc(l.bottle || '—') + '</span></div>' +
      (rows.length ? '<table class="logtable"><thead><tr><th>日付</th><th>菌糸ビン</th><th class="w">体重</th>' + (canEditEx ? '<th></th>' : '') + '</tr></thead><tbody>' + logRows + '</tbody></table>' : '<p class="small muted">記録はまだありません。</p>') + '</section>' +
      mvCard +
      stateForm +
      (isActiveLarva(l) ? '<a class="btn block" href="#/new/adult?from=' + encodeURIComponent(l.id) + '">羽化した → 成虫として登録</a>' : '') +
      (l.state === '羽化' ? (function () {
        var ad = D.adults.filter(function (a) { return a.from === l.id; })[0];
        return ad ? '<a class="card row-link" href="' + link('adult', ad.id) + '"><div><div class="small muted">成虫</div><div style="font-weight:700">' + esc(ad.id) + '</div></div>' + I.chev + '</a>'
          : '<section class="card"><div class="small muted">成虫</div><div>まだ成虫として登録されていません。</div></section>';
      })() : '') +
      '</main>';
  }

  /* ---------- 画面: 記録を直す(交換ログ・置き場所ログの1行) ---------- */
  function editGone(id) {
    return '<main class="screen no-nav">' + backBar(link('larva', id), id) + notice() +
      '<section class="card"><b>この記録は見つかりません</b><p class="small muted" style="margin-top:6px">シートで先に変わったか、消された可能性があります。個体の画面に戻って、読み直してください。</p></section>' +
      '<a class="btn block" href="' + link('larva', id) + '">個体の画面へ</a></main>';
  }
  function viewEdit(kind, id, row) {
    if (!S.data || (kind !== 'ex' && kind !== 'mv')) return viewHome();
    var D = S.data, l = larvaById(id), r = l ? findRow(kind, id, row) : null;
    if (!l || !r) return editGone(id);
    var d0 = dateInput(r.date), fields, old, title, sub, wonly = false;
    if (kind === 'ex') {
      wonly = r.n == null;
      sub = r.n === 0 ? '割出時の記録' : (r.n != null ? r.n + '回目の交換' : '体重だけの記録');
      old = { date: r.date, medium: r.medium, cc: r.cc, weight: r.weight, note: r.note };
      title = '交換・体重の記録を直す';
      fields = lab('日付', inp('date', 'date', d0, ' required'));
      if (!wonly) {
        fields += lab('菌糸', sel('medium', withCur(D.raw.media, r.medium), r.medium, '選んでください', ' required')) +
          lab('容量(cc)', sel('cc', withCur(D.raw.capacities, r.cc), r.cc, '選んでください', ' required'));
      }
      fields += lab('体重(g)', inp('weight', 'text', r.weight != null ? r.weight : '', ' inputmode="decimal" autocomplete="off"'), wonly ? '' : '空欄にすると、体重なしの記録になります。') +
        lab('備考(任意)', inp('note', 'text', r.note, ' maxlength="200"'));
    } else {
      sub = '置き場所の記録';
      old = { date: r.date, place: r.place, note: r.note };
      title = '置き場所の記録を直す';
      var latest = (D.moves[id] || []).slice(-1)[0];
      var isLatest = latest && latest.row === r.row;
      fields = lab('日付', inp('date', 'date', d0, ' required')) +
        lab('置き場所', sel('place', withCur(D.places, r.place), r.place, '選んでください', ' required')) +
        lab('備考(任意)', inp('note', 'text', r.note, ' maxlength="200"'));
      sub += isLatest ? '(いちばん新しい記録)' : '';
    }
    var formKind = kind === 'ex' ? 'exedit' : 'mvedit';
    var hint = kind === 'mv' ? '交換の記録とは別です。いちばん新しい記録を直すと、いまの置き場所も変わります。' : '交換した日と、場所を変えた日は別々に直します。';
    return '<main class="screen no-nav">' + backBar(link('larva', id), id) + notice() +
      '<div><h1 style="font-size:24px">' + title + '</h1><div class="small muted" style="margin-top:6px">' + esc(id) + ' · ' + esc(sub) + '</div></div>' +
      '<form class="form" data-form="' + formKind + '" data-id="' + esc(id) + '" data-row="' + r.row + '" data-wonly="' + (wonly ? '1' : '') + '" data-old="' + esc(JSON.stringify(old)) + '" autocomplete="off" novalidate>' +
      fields + '<p class="small muted">' + hint + '</p>' +
      '<p class="error form-error" role="alert" hidden></p>' +
      '<button class="btn primary block" type="submit" data-label="直す">直す</button></form>' +
      '<button type="button" class="btn danger block" data-act="rowdel" data-kind="' + kind + '" data-id="' + esc(id) + '" data-row="' + r.row + '" data-old="' + esc(JSON.stringify(old)) + '">この行を消す</button>' +
      '<p class="small muted">消すと、シートのその行の入力が空になります(行は残ります)。</p></main>';
  }

  /* ---------- 画面: 成虫・産卵セット ---------- */
  function viewAdult(id) {
    var D = S.data;
    var a = D.adults.filter(function (x) { return x.id === id; })[0];
    if (!a) return notFound(id, 'list');
    var from = a.from ? '<a href="' + link('larva', a.from) + '" style="text-decoration:underline">' + esc(a.from) + '</a>' : '';
    var sets = D.sets.filter(function (s) { return s.m === a.id || s.f === a.id; });
    return '<main class="screen no-nav">' + backBar('#/list', '成虫') + notice() +
      '<div><h1 class="id-title">' + esc(a.id) + '</h1><div class="chips" style="margin-top:8px">' +
      [spLabel(a.sp), a.sex, a.state].filter(Boolean).map(function (c) { return '<span class="chip">' + esc(c) + '</span>'; }).join('') + '</div></div>' +
      '<section class="card"><div class="section-title"><b>個体情報</b></div>' + kv([
        ['種別 / 学名', spLabel(a.sp), true],
        a.origin ? ['産地', a.origin, true] : null,
        a.bname ? ['血統', a.bname, true] : null,
        ['累代', a.gen], ['サイズ', a.size != null ? g1(a.size) + ' mm' : ''], ['入手元', a.source],
        ['入手日', a.got], ['元の幼虫', from, false, true], a.note ? ['備考', a.note, true] : null]) + '</section>' +
      (sets.length ? '<section class="card"><div class="section-title"><b>産卵セット</b></div><div class="linklist">' + sets.map(function (s) {
        return '<a href="' + link('set', s.id) + '"><span>' + esc(s.id) + '</span><span class="muted small">' + esc(s.lineIdea) + '</span></a>';
      }).join('') + '</div></section>' : '') +
      '<form class="card form" data-form="astate" data-id="' + esc(a.id) + '" autocomplete="off" novalidate>' +
      '<div class="section-title"><b>状態</b><span class="small muted">親種にすると、産卵セットの親に選べます</span></div>' +
      lab('状態を選ぶ', sel('state', D.raw.adultStates || [a.state], a.state, '', ' required')) +
      '<p class="error form-error" role="alert" hidden></p>' +
      '<button class="btn block" type="submit" data-label="状態を変える">状態を変える</button></form>' +
      (a.state === '親種' ? '<a class="btn block" href="#/new/set?parent=' + encodeURIComponent(a.id) + '">この成虫で産卵セットを作る</a>' : '') +
      '</main>';
  }

  function viewSet(id) {
    var D = S.data;
    var s = D.sets.filter(function (x) { return x.id === id; })[0];
    if (!s) return notFound(id, 'list');
    var parent = function (pid) { return pid ? '<a href="' + link('adult', pid) + '" style="text-decoration:underline">' + esc(pid) + '</a>' : ''; };
    var kids = D.larvae.filter(function (l) { return l.setId === s.id; });
    return '<main class="screen no-nav">' + backBar('#/list', '産卵セット') + notice() +
      '<div><h1 class="id-title">' + esc(s.id) + '</h1><div class="chips" style="margin-top:8px"><span class="chip">' + esc(spLabel(s.sp)) + '</span>' +
      (s.lineIdea ? '<span class="chip">ライン案 ' + esc(s.lineIdea) + '</span>' : '') + '</div></div>' +
      '<section class="card">' + kv([
        ['♂親', parent(s.m), false, true], ['♀親', parent(s.f), false, true], ['セット日', s.setDate], ['割出日', s.split],
        ['幼虫数', s.count != null ? s.count + '頭' : ''], s.note ? ['備考', s.note, true] : null]) + '</section>' +
      (kids.length ? '<section class="card"><div class="section-title"><b>この産卵の幼虫</b><span class="small muted">' + kids.length + ' 頭</span></div><div class="linklist">' + kids.map(function (l) {
        return '<a href="' + link('larva', l.id) + '"><span>' + esc(l.id) + '</span><span class="muted small">' + esc(l.state) + '</span></a>';
      }).join('') + '</div></section>' : '') +
      '<a class="btn block" href="#/new/larvae?set=' + encodeURIComponent(s.id) + '">この産卵から幼虫を登録(割出)</a>' +
      '</main>';
  }

  function notFound(id, back) {
    return '<main class="screen no-nav">' + backBar('#/' + back, '見つかりません') +
      '<div class="card"><div style="font-weight:700;overflow-wrap:anywhere">' + esc(id) + '</div><p class="muted" style="margin-top:6px">この ID の記録が、シートにありません。ラベルの ID やシートの内容を確かめてください。</p></div>' +
      '<a class="btn block" href="#/list">一覧へ</a></main>';
  }


  /* ---------- 画面: QR から開いた、誰でも見られる個体の概要(Password なし) ---------- */
  function loadPub(u, id) {
    var url = endpointUrl(), key = u + '/' + id;
    S.pub = { key: key, status: 'loading' };
    if (!url || !u || !id) { S.pub.status = 'err'; return; }
    fetch(url, {
      method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({ action: 'public', user: u, id: id })
    }).then(function (r) { return r.json(); }).then(function (d) {
      if (!S.pub || S.pub.key !== key) return;
      if (d && d.ok && d.item) S.pub = { key: key, status: 'ok', item: d.item };
      else if (d && d.error === 'not_found') S.pub = { key: key, status: 'nf' };
      else S.pub = { key: key, status: 'err' };
    }).catch(function () {
      if (S.pub && S.pub.key === key) S.pub = { key: key, status: 'err' };
    }).then(function () { render(true); });
  }
  function viewPub(u, id) {
    var P = S.pub && S.pub.key === u + '/' + id ? S.pub : null;
    var bar = '<div class="topbar"><span class="crumb">ボトルの情報</span></div>';
    var home = '<a class="btn block" href="#/">' + (store.get(LS.key) ? '自分のデータへ' : 'ログインする') + '</a>';
    if (!P || P.status === 'loading') return '<main class="screen no-nav">' + bar + '<div class="card"><p class="muted">読み込み中…</p></div></main>';
    if (P.status === 'nf') return '<main class="screen no-nav">' + bar + '<div class="card"><div style="font-weight:700;overflow-wrap:anywhere">' + esc(id) + '</div>' +
      '<p class="muted" style="margin-top:6px">この個体は見つかりませんでした。持ち主が記録を消したか、ラベルが古い可能性があります。</p></div>' + home + '</main>';
    if (P.status === 'err') return '<main class="screen no-nav">' + bar + '<div class="card"><p class="muted">読み込めませんでした。電波のある所でもう一度試してください。</p></div>' +
      '<button type="button" class="btn block" data-act="pubretry">もう一度読み込む</button>' + home + '</main>';
    var it = P.item, ex = it.ex || [];
    var chips = [it.spName || it.sp, it.state].filter(Boolean).map(function (c) { return '<span class="chip">' + esc(c) + '</span>'; }).join('');
    var num = function (v) { return v === '' || v == null ? null : Number(v); };
    var pm = num(it.pm), pf = num(it.pf), es = num(it.esize);
    var info = kv([
      ['種別 / 学名', [it.spName || it.sp, it.spLatin].filter(Boolean).join(' / '), true],
      it.lineDesc ? ['詳細', it.lineDesc, true] : null,
      ['ライン', it.line], ['累代', it.gen],
      ['割出日', it.split],
      (pm != null || pf != null) ? ['親サイズ', '♂ ' + (pm != null ? g1(pm) : '—') + ' mm / ♀ ' + (pf != null ? g1(pf) : '—') + ' mm', true] : null,
      it.eclosion ? ['羽化日', it.eclosion] : null, it.sex ? ['性別', it.sex] : null, es != null ? ['羽化サイズ', g1(es) + ' mm'] : null
    ]);
    var rows = ex.map(function (r) {
      var sub = r.n === 0 || r.n === '0' ? '割出' : (r.n !== '' && r.n != null ? r.n + '回目' : '体重のみ');
      var bottle = [r.medium, r.cc !== '' && r.cc != null ? r.cc + 'cc' : ''].filter(Boolean).join(' ');
      var w = num(r.weight);
      return '<tr><td class="d">' + esc(shortDate(r.date)) + '</td><td><span>' + esc(bottle || '—') + '</span><span class="s">' + esc(sub) + '</span></td><td class="w">' + (w != null ? esc(g1(w)) + ' g' : '—') + '</td></tr>';
    }).join('');
    var tbl = rows ? '<section class="card"><div class="section-title"><b>交換と体重</b></div><table class="logtable"><thead><tr><th>日付</th><th>ボトル</th><th>体重</th></tr></thead><tbody>' + rows + '</tbody></table></section>' : '';
    return '<main class="screen no-nav">' + bar +
      '<section class="card"><div style="font-weight:700;font-size:1.15rem;overflow-wrap:anywhere">' + esc(it.id) + '</div><div class="chips" style="margin-top:8px">' + chips + '</div></section>' +
      '<section class="card">' + info + '</section>' + tbl +
      '<p class="small muted">持ち主が、ラベルの QR で見せている情報です。備考や置き場所は出ません。</p>' + home + '</main>';
  }

  /* ---------- 温度の推移グラフ ---------- */
  /* 窓口の action:'temps' が、期間ごとの系列を返す: {range, t0, t1, step(ms), rows:[[時刻ms, エリア1, エリア2, エリア3], ...], stats:{場所:{min,minT,max,maxT,avg,n}}} */
  var TR = { range: '24h', hide: {}, cur: null, series: {} };
  var TR_RANGES = [['24h', '24時間', 24 * 3600000], ['7d', '7日', 7 * 86400000], ['30d', '30日', 30 * 86400000]];
  var TR_CLS = { 'エリア1': 'c1', 'エリア2': 'c2', 'エリア3': 'c3' };
  var CH = null; // いま描いているグラフの幾何(ポインターの操作で使う)
  function two(n) { return ('0' + n).slice(-2); }
  function mdhm(t) { var d = new Date(t); return d.getMonth() + 1 + '/' + d.getDate() + ' ' + d.getHours() + ':' + two(d.getMinutes()); }

  function trSpan() { for (var i = 0; i < TR_RANGES.length; i++) if (TR_RANGES[i][0] === TR.range) return TR_RANGES[i][2]; return 86400000; }
  function ensureSeries(force) {
    var key = TR.range, cur = TR.series[key];
    if (!force && cur && (cur.status === 'loading' || cur.status === 'loading2' || cur.status === 'err' || cur.status === 'nokey' || cur.status === 'none' || (cur.status === 'ok' && Date.now() - cur.at < 60000))) return;
    var url = endpointUrl(), k = store.get(LS.key);
    if (!url || !k) return;
    var prev = cur && cur.status === 'ok' ? cur : null;
    TR.series[key] = prev ? Object.assign({}, prev, { status: 'loading2' }) : { status: 'loading' };
    fetch(url, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify({ user: store.get(LS.user) || '', key: k, action: 'temps', range: key }) })
      .then(function (r) { return r.json(); }).then(function (d) {
        if (d && d.ok && d.series) { TR.series[key] = { status: 'ok', at: Date.now(), s: d.series }; if (key === TR.range) TR.cur = null; }
        else if (d && d.ok && d.series === null) TR.series[key] = { status: 'none' };
        else TR.series[key] = prev || { status: d && d.error === 'unauthorized' ? 'nokey' : 'err' };
      }).catch(function () { TR.series[key] = prev || { status: 'err' }; })
      .then(function () { if (route()[0] === 'temp') render(); });
  }
  /* 24時間は、読み取りの temps.recent でも描ける(窓口が古いとき・通信できないとき) */
  function seriesNow() {
    var e = TR.series[TR.range];
    if (e && (e.status === 'ok' || e.status === 'loading2') && e.s) return e.s;
    if (TR.range === '24h' && S.data && S.data.temps && S.data.temps.recent && S.data.temps.recent.length && (!e || e.status === 'err')) {
      var rc = S.data.temps.recent;
      return { range: '24h', t1: Date.now(), step: 900000, rows: rc, stats: null, fallback: true };
    }
    return null;
  }
  function niceTicks(lo, hi) {
    var span = hi - lo, steps = [0.5, 1, 2, 5, 10], st = 10, i;
    for (i = 0; i < steps.length; i++) if (span / steps[i] <= 6) { st = steps[i]; break; }
    var a = Math.ceil(lo / st) * st, out = [];
    for (; a <= hi + 1e-9; a += st) out.push(Math.round(a * 10) / 10);
    return out;
  }
  function xTicks(t0, t1, range) {
    var out = [], d = new Date(t0), t;
    if (range === '24h') {
      d.setMinutes(0, 0, 0); d.setHours(d.getHours() + 1);
      for (t = d.getTime(); t <= t1; t += 3600000) { var h = new Date(t).getHours(); if (h % 6 === 0) out.push({ t: t, label: h + '時' }); }
    } else {
      d.setHours(0, 0, 0, 0); d.setDate(d.getDate() + 1);
      var all = [];
      while (d.getTime() <= t1) { all.push(d.getTime()); d.setDate(d.getDate() + 1); }
      var every = range === '30d' ? 5 : 1;
      for (var i = all.length - 1, n = 0; i >= 0; i -= every, n++) { var dd = new Date(all[i]); out.unshift({ t: all[i], label: (dd.getMonth() + 1) + '/' + dd.getDate() }); }
    }
    return out;
  }
  function trVisible(names) { return names.filter(function (n) { return !TR.hide[n]; }); }
  function trOut(place, v) { var r = tempRange(place); return v != null && r && ((r.upper != null && v > r.upper) || (r.lower != null && v < r.lower)); }
  function trStats(place, s) {
    var c = TEMP_COL[place], st = s.stats && s.stats[place];
    if (st && st.n) return st;
    var min = null, max = null, sum = 0, n = 0, minT = 0, maxT = 0;
    s.rows.forEach(function (r) { var v = r[c]; if (v == null) return; n++; sum += v; if (min == null || v < min) { min = v; minT = r[0]; } if (max == null || v > max) { max = v; maxT = r[0]; } });
    return n ? { min: min, minT: minT, max: max, maxT: maxT, avg: sum / n, n: n } : null;
  }
  function trOutHours(place, s) {
    var c = TEMP_COL[place], r = tempRange(place), step = s.step || 900000, cnt = 0, any = false;
    if (!r) return null;
    s.rows.forEach(function (row) { var v = row[c]; if (v == null) return; any = true; if (trOut(place, v)) cnt++; });
    return any ? cnt * step / 3600000 : null;
  }
  function trReadout() {
    if (!CH) return '';
    var row = CH.rows[CH.cur];
    if (!row) return '<span class="muted">データがありません</span>';
    return '<b>' + esc(mdhm(row[0])) + '</b>' + CH.names.map(function (n) {
      var v = row[TEMP_COL[n]];
      return '<span class="rd"><i class="dot ' + TR_CLS[n] + '"></i>' + esc(n) + ' <b' + (trOut(n, v) ? ' style="color:var(--alert)"' : '') + '>' + (v == null ? '—' : g1(v) + '℃') + '</b></span>';
    }).join('');
  }
  function trendChart(names) {
    var s = seriesNow(), e = TR.series[TR.range], W = 360, H = 210, L = 32, R = 10, T = 10, B = 22;
    if (!s) {
      if (e && e.status === 'err') return '<div class="card"><p class="muted">グラフのデータを読み込めませんでした。</p><button class="btn block" style="margin-top:10px" data-act="tretry">もう一度読み込む</button></div>';
      return '<div class="card tchart-empty"><span class="muted">グラフを読み込んでいます…</span></div>';
    }
    var vis = trVisible(names), span = trSpan(), t1 = s.t1 || Date.now(), t0 = t1 - span, rows = s.rows || [];
    var pw = W - L - R, ph = H - T - B;
    var X = function (t) { return L + (t - t0) / (t1 - t0) * pw; };
    var lo = null, hi = null;
    vis.forEach(function (n) {
      var c = TEMP_COL[n];
      rows.forEach(function (r) { var v = r[c]; if (v == null) return; if (lo == null || v < lo) lo = v; if (hi == null || v > hi) hi = v; });
    });
    var band = null;
    if (vis.length === 1) { var rg = tempRange(vis[0]); if (rg && rg.lower != null && rg.upper != null) band = rg; }
    if (band) { lo = lo == null ? band.lower : Math.min(lo, band.lower); hi = hi == null ? band.upper : Math.max(hi, band.upper); }
    if (lo == null) { lo = 15; hi = 30; }
    lo -= 0.6; hi += 0.6;
    if (hi - lo < 3) { var mid = (hi + lo) / 2; lo = mid - 1.5; hi = mid + 1.5; }
    var Y = function (v) { return T + (hi - v) / (hi - lo) * ph; };
    var out = '<svg class="tsvg" viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="温度の推移グラフ">';
    niceTicks(lo, hi).forEach(function (v) {
      out += '<line class="grid" x1="' + L + '" x2="' + (W - R) + '" y1="' + Y(v).toFixed(1) + '" y2="' + Y(v).toFixed(1) + '"/><text class="ax" x="' + (L - 5) + '" y="' + (Y(v) + 3.5).toFixed(1) + '" text-anchor="end">' + v + '</text>';
    });
    xTicks(t0, t1, TR.range).forEach(function (k) {
      var x = X(k.t).toFixed(1);
      out += '<line class="grid v" x1="' + x + '" x2="' + x + '" y1="' + T + '" y2="' + (T + ph) + '"/><text class="ax" x="' + x + '" y="' + (H - 6) + '" text-anchor="middle">' + esc(k.label) + '</text>';
    });
    if (band) {
      var cls = TR_CLS[vis[0]];
      out += '<rect class="band ' + cls + '" x="' + L + '" y="' + Y(band.upper).toFixed(1) + '" width="' + pw + '" height="' + (Y(band.lower) - Y(band.upper)).toFixed(1) + '"/>' +
        '<line class="bl ' + cls + '" x1="' + L + '" x2="' + (W - R) + '" y1="' + Y(band.upper).toFixed(1) + '" y2="' + Y(band.upper).toFixed(1) + '"/><line class="bl ' + cls + '" x1="' + L + '" x2="' + (W - R) + '" y1="' + Y(band.lower).toFixed(1) + '" y2="' + Y(band.lower).toFixed(1) + '"/>';
    }
    var gap = (s.step || 900000) * ((s.step || 900000) > 900000 ? 1.6 : 2.6);
    vis.forEach(function (n) {
      var c = TEMP_COL[n], d = '', prevT = null, pen = false, lone = '';
      rows.forEach(function (r, i) {
        var v = r[c];
        if (v == null || r[0] < t0 - gap) { pen = false; prevT = null; return; }
        if (pen && prevT != null && r[0] - prevT > gap) pen = false;
        var nx = rows[i + 1], isLone = !pen && (!nx || nx[c] == null || nx[0] - r[0] > gap);
        if (isLone) lone += '<circle class="pt ' + TR_CLS[n] + '" cx="' + X(r[0]).toFixed(1) + '" cy="' + Y(v).toFixed(1) + '" r="1.8"/>';
        d += (pen ? 'L' : 'M') + X(r[0]).toFixed(1) + ' ' + Y(v).toFixed(1);
        pen = true; prevT = r[0];
      });
      out += '<path class="ln ' + TR_CLS[n] + '" d="' + d + '"/>' + lone;
    });
    var last = -1; for (var i = rows.length - 1; i >= 0; i--) { if (vis.some(function (n) { return rows[i][TEMP_COL[n]] != null; })) { last = i; break; } }
    if (TR.cur == null || TR.cur >= rows.length) TR.cur = last;
    out += '<line class="cx" id="tcx" y1="' + T + '" y2="' + (T + ph) + '" x1="0" x2="0" visibility="hidden"/>';
    vis.forEach(function (n) { out += '<circle class="cd ' + TR_CLS[n] + '" data-p="' + esc(n) + '" r="4" cx="0" cy="0" visibility="hidden"/>'; });
    out += '<rect class="thit" x="' + L + '" y="' + T + '" width="' + pw + '" height="' + ph + '" fill="transparent"/></svg>';
    CH = { rows: rows, names: vis, cur: TR.cur, t0: t0, t1: t1, W: W, L: L, R: R, pw: pw, X: X, Y: Y };
    var legend = band ? '<p class="small muted tnote">色の帯は、' + esc(vis[0]) + ' の設定した範囲(' + g1(band.lower) + ' 〜 ' + g1(band.upper) + ' ℃)です。</p>' : (vis.length > 1 ? '<p class="small muted tnote">1か所だけ表示すると、設定した範囲が帯で出ます。</p>' : '');
    return '<div class="card tchart"><div class="trd" id="trd">' + trReadout() + '</div>' + out + legend +
      (s.fallback ? '<p class="small muted tnote">直近24時間のみ(窓口が7日・30日に未対応のときの簡易表示です)。</p>' : '') + '</div>';
  }
  function trStatRows(names) {
    var s = seriesNow(); if (!s) return '';
    var vis = trVisible(names);
    if (!vis.length) return '';
    var rows = vis.map(function (n) {
      var st = trStats(n, s), oh = trOutHours(n, s);
      if (!st) return '<div class="tsr"><span><i class="dot ' + TR_CLS[n] + '"></i>' + esc(n) + '</span><span class="muted">データなし</span></div>';
      return '<div class="tsr"><span><i class="dot ' + TR_CLS[n] + '"></i>' + esc(n) + '</span><span class="muted">平均 <b class="tx">' + g1(st.avg) + '</b> ・ 最低 ' + g1(st.min) + '(' + esc(mdhm(st.minT)) + ') ・ 最高 ' + g1(st.max) + '(' + esc(mdhm(st.maxT)) + ')' +
        (oh != null ? ' ・ 範囲外 ' + (oh < 0.1 ? 'なし' : (oh < 10 ? (Math.round(oh * 10) / 10) : Math.round(oh)) + ' 時間') : '') + '</span></div>';
    }).join('');
    return '<div class="group"><h2>この期間のまとめ</h2><div class="rows tstats">' + rows + '</div></div>';
  }
  function trControls(names) {
    var seg = TR_RANGES.map(function (r) { return '<button type="button" data-act="trange" data-v="' + r[0] + '" aria-pressed="' + (TR.range === r[0]) + '">' + r[1] + '</button>'; }).join('');
    var chips = names.map(function (n) { return '<button type="button" class="tchip" data-act="tplace" data-v="' + esc(n) + '" aria-pressed="' + !TR.hide[n] + '"><i class="dot ' + TR_CLS[n] + '"></i>' + esc(n) + '</button>'; }).join('');
    return '<div class="seg" role="group" aria-label="期間">' + seg + '</div><div class="tchips" role="group" aria-label="表示する場所">' + chips + '</div>';
  }
  /* グラフの上でなぞる(タッチ・マウス)。縦のスクロールは邪魔しない */
  function trMove(e) {
    var hit = e.target.closest ? e.target.closest('.thit') : null;
    if (!hit || !CH) return;
    var svg = hit.ownerSVGElement, rc = svg.getBoundingClientRect();
    var vx = (e.clientX - rc.left) / rc.width * CH.W;
    var t = CH.t0 + (vx - CH.L) / CH.pw * (CH.t1 - CH.t0), rows = CH.rows, lo = 0, hi = rows.length - 1, best = -1, bd = 1e18;
    if (!rows.length) return;
    while (lo <= hi) { var m = (lo + hi) >> 1; if (rows[m][0] < t) lo = m + 1; else hi = m - 1; }
    [lo - 1, lo].forEach(function (i) {
      if (i < 0 || i >= rows.length) return;
      var ok = CH.names.some(function (n) { return rows[i][TEMP_COL[n]] != null; });
      var d = Math.abs(rows[i][0] - t);
      if (ok && d < bd) { bd = d; best = i; }
    });
    if (best < 0) return;
    TR.cur = CH.cur = best; trPaint();
  }
  function trPaint() {
    if (!CH) return;
    var row = CH.rows[CH.cur], app = document.getElementById('app');
    var cx = app.querySelector('#tcx'), rd = app.querySelector('#trd');
    if (!row || !cx) return;
    var x = CH.X(row[0]).toFixed(1);
    cx.setAttribute('x1', x); cx.setAttribute('x2', x); cx.setAttribute('visibility', 'visible');
    app.querySelectorAll('.cd').forEach(function (c) {
      var v = row[TEMP_COL[c.getAttribute('data-p')]];
      if (v == null) { c.setAttribute('visibility', 'hidden'); return; }
      c.setAttribute('cx', x); c.setAttribute('cy', CH.Y(v).toFixed(1)); c.setAttribute('visibility', 'visible');
    });
    if (rd) rd.innerHTML = trReadout();
  }
  document.addEventListener('pointerdown', trMove);
  document.addEventListener('pointermove', trMove);
  new MutationObserver(function () { if (document.querySelector('.tchart .tsvg')) trPaint(); }).observe(document.getElementById('app'), { childList: true });

  /* ---------- 画面: 温度 ---------- */
  function viewTemp() {
    var D = S.data, th = D.alerts.thresholds || [];
    var L = tempLatest();
    var names = (th.length ? th.map(function (t) { return t.place; }) : ['エリア1', 'エリア2', 'エリア3']).filter(function (n) { return TEMP_COL[n]; });
    ensureSeries();
    var body = L || seriesNow()
      ? trControls(names) + trendChart(names) + trStatRows(names) + (L && tempStale() ? '<p class="error">温度の更新が止まっています。ESP32 の電源と Wi-Fi を見てください。</p>' : '')
      : '<div class="card"><div style="font-weight:700">温度の記録はまだありません</div><p class="muted" style="margin-top:4px">ESP32 とセンサーを接続すると、ここに推移のグラフと、最高・最低が出ます。</p></div>';
    return '<main class="screen">' +
      '<div class="head"><div><h1>温度</h1><span class="sub">' + esc(tempSub()) + '</span></div>' + refreshBtn() + '</div>' +
      tempTiles(false) + body +
      '<div class="group"><h2>通知のしきい値(シートの設定)</h2><div class="rows">' +
      (th.length ? th.map(function (t) { return '<div><span>' + esc(t.place) + '</span><span class="muted">' + g1(t.lower) + ' 〜 ' + g1(t.upper) + ' ℃</span></div>'; }).join('') : '<div><span class="muted">設定がありません</span></div>') +
      '</div></div></main>' + nav('temp');
  }

  /* ---------- 積算温度(幼虫ごと。窓口の action:'accum') ---------- */
  var ACC = {};   // 幼虫ID → {status:'loading'|'ok'|'none'|'err', at, d}
  function ensureAccum(id) {
    var cur = ACC[id];
    if (cur && (cur.status === 'loading' || cur.status === 'none' || cur.status === 'err' || (cur.status === 'ok' && Date.now() - cur.at < 10 * 60000))) return;
    var url = endpointUrl(), k = store.get(LS.key);
    if (!url || !k) return;
    ACC[id] = { status: 'loading' };
    fetch(url, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify({ user: store.get(LS.user) || '', key: k, action: 'accum', id: id }) })
      .then(function (r) { return r.json(); }).then(function (d) {
        if (d && d.ok && d.accum && d.accum.found) ACC[id] = { status: d.accum.none ? 'none' : 'ok', at: Date.now(), d: d.accum };
        else if (d && d.ok) ACC[id] = { status: 'none', d: { none: '' } };
        else ACC[id] = { status: 'err' };
      }).catch(function () { ACC[id] = { status: 'err' }; })
      .then(function () { var r = route(); if (r[0] === 'larva' && r[1] === id) render(); });
  }
  function accumHtml(id) {
    if (!S.data || !S.data.temps) return '<div class="muted">センサーを接続すると、ここに出ます。</div>';
    ensureAccum(id);
    var e = ACC[id];
    if (!e || e.status === 'loading') return '<div class="muted">計算しています…</div>';
    if (e.status === 'err') return '<div class="muted">読み込めませんでした。</div><button type="button" class="btn" data-act="accretry" data-id="' + esc(id) + '" style="margin-top:8px">もう一度</button>';
    var d = e.d || {};
    if (e.status === 'none') return '<div class="muted">' + esc(d.none || 'この個体は、計算の対象ではありません。') + '</div>';
    var p = function (n) { return Math.round(n).toLocaleString('ja-JP'); };
    var rows = (d.byPlace || []).map(function (b) {
      return '<div><span>' + esc(b.place) + '</span><span class="muted">' + b.days + ' 日 · ' + p(b.sum) + ' ℃日</span></div>';
    }).join('');
    return '<div style="display:flex;align-items:baseline;gap:6px"><b style="font-size:26px">' + p(d.total) + '</b><span class="muted">℃日</span>' +
      '<span class="small muted" style="margin-left:auto">' + esc(d.from) + ' 〜 ' + esc(d.to) + '(' + d.days + ' 日)</span></div>' +
      '<div class="small" style="margin-top:6px">実測 ' + p(d.measured) + ' ℃日(' + d.mDays + ' 日)' + (d.eDays ? ' ・ 推定 ' + p(d.estimated) + ' ℃日(' + d.eDays + ' 日)' : '') + '</div>' +
      (d.eDays ? '<p class="small muted" style="margin-top:4px">推定は、温度の記録がない日を、仮に ' + g1(d.assumed) + ' ℃として数えたものです(推測)。</p>' : '') +
      (rows ? '<div class="rows" style="margin-top:8px">' + rows + '</div>' : '');
  }

  /* ---------- 画面: QR を読む ---------- */
  /* QR の中身は、アプリの URL(?u=ユーザーID&id=ボトルID)、または ID だけ(古いラベル) */
  function qrRoute(u, id) {
    var me = (store.get(LS.user) || '').trim().toLowerCase();
    if (u && !(store.get(LS.key) && me === u.trim().toLowerCase())) return '#/pub/' + encodeURIComponent(u.trim()) + '/' + encodeURIComponent(id);
    return '#/item/' + encodeURIComponent(id);
  }
  var SC = { on: false, stream: null, raf: 0, jq: false, canvas: null };
  function scanMsg(t, bad) { var m = document.getElementById('scanmsg'); if (m) { m.textContent = t; m.className = bad ? 'error' : 'hint'; } }
  function scanStop() {
    SC.on = false;
    if (SC.raf) { cancelAnimationFrame(SC.raf); SC.raf = 0; }
    if (SC.stream) { try { SC.stream.getTracks().forEach(function (t) { t.stop(); }); } catch (e) { /* 無視 */ } SC.stream = null; }
  }
  function scanGo(text) {
    text = String(text || '').trim();
    var u = '', id = '';
    try { var url = new URL(text); id = url.searchParams.get('id') || ''; u = url.searchParams.get('u') || ''; } catch (e) { id = text; }
    if (!/^[A-Za-z0-9._-]{2,60}$/.test(id) || (u && !/^[A-Za-z0-9._-]{1,60}$/.test(u))) return false;
    scanStop();
    try { if (navigator.vibrate) navigator.vibrate(40); } catch (e) { /* 無視 */ }
    location.hash = qrRoute(u, id);
    return true;
  }
  function loadJsQR(cb) {
    if (window.jsQR) { cb(true); return; }
    var sc = document.createElement('script');
    sc.src = 'vendor/jsQR.min.js';
    sc.onload = function () { cb(!!window.jsQR); };
    sc.onerror = function () { cb(false); };
    document.head.appendChild(sc);
  }
  function scanStart() {
    if (SC.on) return;
    var v = document.getElementById('scanv');
    if (!v) return;
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) { scanMsg('このブラウザではカメラが使えません。下に ID を入れてください。', true); return; }
    SC.on = true;
    scanMsg('カメラを起動しています…');
    loadJsQR(function (ok) {
      if (!SC.on) return;
      if (!ok) { SC.on = false; scanMsg('読み取りの部品を読み込めませんでした。通信を確かめてください。下に ID を入れても開けます。', true); return; }
      navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: 'environment' } }, audio: false }).then(function (stream) {
        var vv = document.getElementById('scanv');
        if (!SC.on || !vv) { stream.getTracks().forEach(function (t) { t.stop(); }); SC.on = false; return; }
        SC.stream = stream;
        vv.srcObject = stream;
        vv.setAttribute('playsinline', '');
        var pl = vv.play(); if (pl && pl.catch) pl.catch(function () { /* 無視 */ });
        scanMsg('ラベルの QR を、枠に入れてください。');
        var cv = SC.canvas || (SC.canvas = document.createElement('canvas')), cx = cv.getContext('2d', { willReadFrequently: true }), n = 0;
        (function tick() {
          if (!SC.on) return;
          SC.raf = requestAnimationFrame(tick);
          if ((n++ % 3) !== 0 || vv.readyState < 2 || !vv.videoWidth) return;
          var sc = Math.min(1, 720 / vv.videoWidth);
          cv.width = Math.round(vv.videoWidth * sc); cv.height = Math.round(vv.videoHeight * sc);
          cx.drawImage(vv, 0, 0, cv.width, cv.height);
          var im = cx.getImageData(0, 0, cv.width, cv.height), code = window.jsQR(im.data, im.width, im.height, { inversionAttempts: 'dontInvert' });
          if (code && code.data && !scanGo(code.data)) scanMsg('この QR は、クワガタ管理のラベルではないようです。', true);
        })();
      }).catch(function (err) {
        SC.on = false;
        scanMsg(err && err.name === 'NotAllowedError' ? 'カメラが許可されていません。iPhone の「設定」で、このアプリのカメラを許可してください。下に ID を入れても開けます。' : 'カメラを開けませんでした。下に ID を入れても開けます。', true);
      });
    });
  }
  function viewScan() {
    return '<main class="screen">' + backBar('#/', 'QR を読む') +
      '<div class="scanbox"><video id="scanv" playsinline muted autoplay></video><div class="scanframe"></div></div>' +
      '<p class="hint" id="scanmsg">カメラを起動しています…</p>' +
      '<div class="group"><h2>ID を入れて開く</h2><div class="card" style="display:flex;gap:8px">' +
      '<input id="scanid" placeholder="例 MT-NE1-26-01" autocomplete="off" autocapitalize="characters" autocorrect="off" spellcheck="false" maxlength="60">' +
      '<button type="button" class="btn" data-act="scanid" style="width:auto;white-space:nowrap">開く</button></div></div></main>' + nav('home');
  }

  /* ---------- 画面: 設定 ---------- */
  /* ----- 設定の変更 ----- */
  function openFold(key) { return (S.open || []).indexOf(key) >= 0 ? ' open' : ''; }
  function listFold(list, label, items, show, keyOf) {
    keyOf = keyOf || function (v) { return v; };
    var D = S.data;
    var chips = (items || []).map(function (it) {
      return '<span class="chip rm">' + esc(show(it)) + '<button type="button" class="x" data-act="setdel" data-list="' + list + '" data-v="' + esc(keyOf(it)) + '" aria-label="' + esc(show(it)) + ' を消す">×</button></span>';
    }).join('') || '<span class="muted">まだありません</span>';
    var f = function (name, ph, extra) { return '<input name="' + name + '" placeholder="' + esc(ph) + '" autocomplete="off" autocapitalize="off"' + (extra || '') + '>'; };
    var noSubmit = false;
    /* 種は、「種マスター」の候補から選ぶだけ(自由に作れない)。マスターのシートが無いときだけ、従来の入力 */
    var speciesAddFields = function (f) {
      var master = D.raw.speciesMaster;
      if (!master) return f('code', 'コード(英数字)', ' maxlength="6"') + f('name', '和名', ' maxlength="40"') + f('latin', '学名(任意)', ' maxlength="80"');
      var have = {};
      (D.raw.species || []).forEach(function (x) { have[String(x.code).toLowerCase()] = true; });
      var cands = master.filter(function (m) { return !have[String(m.code).toLowerCase()]; })
        .map(function (m) { return [m.code, m.name + '(' + m.code + ')' + (m.group ? ' ' + m.group : '')]; });
      if (!cands.length) { noSubmit = true; return '<p class="hint">候補はすべて入っています。</p>'; }
      return sel('code', cands, '', '飼っている種を選ぶ') + '<p class="hint">足せるのは、「種マスター」にある種だけです。ない種は、スプレッドシートの「種マスター」に足してください。</p>';
    };
    var fields = list === 'bloodlines' ? f('code', 'コード(英数字)', ' maxlength="8"') + f('meaning', '意味(任意)', ' maxlength="40"')
      : list === 'species' ? speciesAddFields(f)
      : list === 'lines' ? f('code', 'ライン記号(英数字)', ' maxlength="10"') + sel('sp', (D.raw.species || []).map(function (x) { return [x.code, x.name]; }), '', '種を選ぶ') + f('desc', '内容(任意)', ' maxlength="60"') + f('note', '備考(任意)', ' maxlength="100"')
      : list === 'capacities' ? f('value', '容量 cc(例 1400)', ' inputmode="numeric"')
      : f('value', list === 'places' ? '新しい置き場所' : '新しい菌糸', ' maxlength="40"');
    return '<details class="fold" data-key="' + list + '"' + openFold(list) + '><summary><span>' + label + '</span><span class="muted">' + (items || []).length + ' 件</span>' + I.chev + '</summary>' +
      '<div class="fold-body">' + chips + '</div>' +
      '<form class="setadd" data-form="setting" data-op="setting_add" data-list="' + list + '" autocomplete="off" novalidate>' + fields +
      '<p class="error form-error" role="alert" hidden></p>' +
      (noSubmit ? '' : '<button class="btn" type="submit" data-label="足す">足す</button>') + '</form></details>';
  }
  function alertsHtml() {
    var D = S.data, al = D.alerts || {}, th = al.thresholds || [];
    /* 表の場所名(エリア1)と、置き場所の名前(部屋 (エリア1))は、同じものとして扱う */
    var used = {};
    var matchTh = function (n) {
      var i, t;
      for (i = 0; i < th.length; i++) if (th[i].place === n) return th[i];
      for (i = 0; i < th.length; i++) { t = th[i]; if (!used[t.place] && t.place && (n.indexOf('(' + t.place + ')') >= 0 || n.indexOf('\uFF08' + t.place + '\uFF09') >= 0 || n.slice(-t.place.length) === t.place)) return t; }
      return null;
    };
    var items = (D.places || []).map(function (n) { var t = matchTh(n); if (t) used[t.place] = true; return { label: n, key: t ? t.place : n, t: t }; });
    th.forEach(function (t) { if (!used[t.place]) items.push({ label: t.place, key: t.place, t: t }); });
    var seg = function (v, label) { return '<button type="button" data-act="mailon" data-v="' + v + '" aria-pressed="' + (al.enabled === (v === 'ON')) + '">' + label + '</button>'; };
    var thRows = items.map(function (it) {
      var n = it.label, t = it.t;
      return '<form class="throw" data-form="setting" data-op="setting_threshold" data-place="' + esc(it.key) + '" autocomplete="off" novalidate>' +
        '<b>' + esc(n) + '</b>' +
        '<label>下限 ℃<input name="lower" inputmode="decimal" value="' + (t ? esc(g1(t.lower)) : '') + '" placeholder="—" aria-label="' + esc(n) + ' の下限"></label>' +
        '<label>上限 ℃<input name="upper" inputmode="decimal" value="' + (t ? esc(g1(t.upper)) : '') + '" placeholder="—" aria-label="' + esc(n) + ' の上限"></label>' +
        '<span class="u">℃</span><button class="btn" type="submit" data-label="保存">保存</button>' +
        (t ? '<button class="btn" type="button" data-act="thdel" data-v="' + esc(it.key) + '" aria-label="' + esc(n) + ' の設定を消す">消す</button>' : '') +
        '<p class="error form-error" role="alert" hidden></p></form>';
    }).join('');
    var rseg = function (v, label) { return '<button type="button" data-act="recoveryon" data-v="' + v + '" aria-pressed="' + ((al.notifyRecovery !== false) === (v === 'ON')) + '">' + label + '</button>'; };
    var cur = al.intervalHours;
    var repOpts = [[0, '最初の1回だけ'], [1, '1時間ごと'], [3, '3時間ごと'], [6, '6時間ごと'], [12, '12時間ごと'], [24, '1日ごと']];
    if (cur != null && isFinite(cur) && !repOpts.some(function (o) { return o[0] === cur; })) repOpts.push([cur, cur + ' 時間ごと']);
    var repHtml = repOpts.map(function (o) { return '<option value="' + o[0] + '"' + (cur === o[0] ? ' selected' : '') + '>' + o[1] + '</option>'; }).join('');
    return '<section class="card form">' +
      '<div class="section-title"><b>通知先</b><span class="small muted">温度の警告は、ここへ</span></div>' +
      '<form class="setrow" data-form="setting" data-op="setting_value" data-key="email" autocomplete="off" novalidate>' +
      '<label>通知先メール<span class="hint">' + (al.emails && al.emails.length ? '登録中: ' + esc(al.emails.join(', ')) + '。' : al.hasEmail ? '登録あり(アドレスは窓口の更新後に表示されます)。' : '未登録(Google アカウントのアドレスに送ります)。') + '複数は , で区切ります。空にして保存すると、消えます。</span>' +
      '<input name="value" type="text" inputmode="email" autocapitalize="off" placeholder="新しいアドレス" maxlength="200"></label>' +
      '<button class="btn" type="submit" data-label="保存">保存</button><p class="error form-error" role="alert" hidden></p></form>' +
      '</section>' +
      '<section class="card form">' +
      '<div class="section-title"><b>温度の警告</b><span class="small muted">いまは ' + (al.enabled == null ? '—' : al.enabled ? 'ON' : 'OFF') + '</span></div>' +
      '<div class="seg" role="group" aria-label="温度の警告メール">' + seg('ON', 'ON') + seg('OFF', 'OFF') + '</div>' +
      '<form class="setrow" data-form="setting" data-op="setting_value" data-key="interval" autocomplete="off" novalidate>' +
      '<label>超えたままのとき<select name="value" aria-label="超えたままのときのくり返し">' + repHtml + '</select><span class="hint">範囲の外にいる間、同じ場所のメールをどのくらいでくり返すか。「最初の1回だけ」は、戻るまで再通知しません。</span></label>' +
      '<button class="btn" type="submit" data-label="保存">保存</button><p class="error form-error" role="alert" hidden></p></form>' +
      '<div class="setrow"><label>戻ったらお知らせ<span class="hint">範囲に戻ったとき、1通お知らせします。</span></label>' +
      '<div class="seg" role="group" aria-label="戻ったらお知らせ">' + rseg('ON', 'ON') + rseg('OFF', 'OFF') + '</div></div>' +
      '</section>' +
      '<section class="card form"><div class="section-title"><b>場所ごとの温度</b><span class="small muted">下限〜上限</span></div>' + thRows +
      '<p class="hint">空にして「保存」はできません。やめるときは「消す」を押します。</p></section>';
  }

  function splitWaitHtml() {
    var D = S.data, sw = D.splitWait || {}, bySp = sw.bySp || {};
    var all = sw.all || {};
    var dAll = { due: all.due || CFG.SPLIT_DUE_DAYS || 45, late: all.late || CFG.SPLIT_LATE_DAYS || 60, ex: all.ex || CFG.EXCHANGE_ALERT_DAYS || 90 };
    var row = function (key, label, cur, hasRow) {
      var f = function (name, ttl, val, ph) {
        return '<label>' + ttl + '<input name="' + name + '" inputmode="numeric" value="' + (val ? esc(String(val)) : '') + '" placeholder="' + esc(String(ph)) + '" aria-label="' + esc(label + ' の' + ttl) + '"></label>';
      };
      return '<form class="throw throw3" data-form="setting" data-op="split_wait" data-sp="' + esc(key) + '" autocomplete="off" novalidate>' +
        '<b>' + esc(label) + '</b>' +
        f('due', '割出(日)', cur && cur.due, dAll.due) + f('late', '遅れ(日)', cur && cur.late, dAll.late) + f('ex', '交換(日)', cur && cur.ex, dAll.ex) +
        '<button class="btn" type="submit" data-label="保存">保存</button>' +
        (hasRow && key !== '全種' ? '<button class="btn" type="button" data-act="splitdel" data-v="' + esc(key) + '" aria-label="' + esc(label) + ' の行を消す">消す</button>' : '') +
        '<p class="error form-error" role="alert" hidden></p></form>';
    };
    var spRows = '';
    ((D.raw && D.raw.species) || []).forEach(function (sp) {
      spRows += row(sp.code, (sp.name || sp.code) + '(' + sp.code + ')', bySp[sp.code], !!bySp[sp.code]);
    });
    return row('全種', '全種(基本)', sw.all, true) +
      (spRows ? '<details class="fold sub" data-key="g-split-sp"' + openFold('g-split-sp') + '><summary><span>種ごとに変える</span>' + I.chev + '</summary><div class="fold-body col">' + spRows + '</div></details>' : '') +
      '<p class="hint">割出: セット日から、この日数で「要対応」、「遅れ」の日数を過ぎると「遅れあり」。交換: 前回の交換(なければ割出)から、この日数で「要対応」。種の欄が空なら、「全種」の値を使います。シートの「設定」でも変えられます。</p>';
  }

  /* 設定の見出し。押すと開く(開いている項目は、保存したあとも開いたまま) */
  function settingFold(key, title, sub, body) {
    return '<div class="group"><div class="rows"><details class="fold" data-key="' + key + '"' + openFold(key) + '><summary><span><b>' + title + '</b>' + (sub ? '<span class="small muted" style="display:block">' + sub + '</span>' : '') + '</span>' + I.chev + '</summary>' +
      '<div class="fold-body col">' + body + '</div></details></div></div>';
  }

  function viewSettings() {
    var D = S.data, mode = store.get(LS.theme) || 'auto';
    var seg = function (v, label) { return '<button data-act="theme" data-v="' + v + '" aria-pressed="' + (mode === v) + '">' + label + '</button>'; };
    var th = D.alerts.thresholds || [];
    var chips = function (a) { return (a || []).map(function (v) { return '<span class="chip">' + esc(v) + '</span>'; }).join(''); };
    var fold = function (label, list, body) {
      return '<details class="fold"><summary><span>' + label + '</span><span class="muted">' + (list || []).length + ' 件</span>' + I.chev + '</summary>' +
        '<div class="fold-body">' + (body || '<span class="muted">設定がありません</span>') + '</div></details>';
    };
    return '<main class="screen">' +
      '<div class="head"><div><h1>設定</h1></div></div>' +
      '<div class="group"><h2>表示</h2><div class="card" style="display:flex;flex-direction:column;gap:10px"><b>テーマ</b>' +
      '<div class="seg" role="group" aria-label="テーマ">' + seg('auto', '自動') + seg('dark', 'ダーク') + seg('light', 'ライト') + '</div>' +
      '<span class="small muted">自動は iPhone の設定に合わせます。</span></div></div>' +
      settingFold('g-mail', 'メール設定', '通知先・温度の警告', alertsHtml()) +
      settingFold('g-split', '目安', '割出・交換の日数(ホームの要対応)', splitWaitHtml()) +
      '<div class="group"><h2>選択肢</h2><div class="rows">' +
      listFold('places', '置き場所', D.places, function (v) { return v; }) +
      listFold('media', '菌糸ビンの種類', D.raw.media, function (v) { return v; }) +
      listFold('capacities', 'ビンの容量', D.raw.capacities, function (c) { return c + ' cc'; }) +
      listFold('bloodlines', '血統コード', D.raw.bloodlines, function (b) { return b.code + (b.meaning ? ' ' + b.meaning : ''); }, function (b) { return b.code; }) +
      listFold('species', '種', D.raw.species, function (x) { return x.name + '(' + x.code + ')'; }, function (x) { return x.code; }) +
      listFold('lines', 'ライン', D.lines, function (l) { return l.code + (l.desc ? ' ' + l.desc : ''); }, function (l) { return l.code; }) +
      '</div><p class="small muted">項目を押すと、中身が開きます。足す・消すは、すぐ反映されます。使われている項目は、消せません。名前を直したいときは、新しく足してから、古いほうを消してください。</p></div>' +
      '<div class="group"><h2>アカウント</h2><div class="rows">' +
      '<div><span>ID</span><span class="muted">' + esc(store.get(LS.user) || '—') + '</span></div>' +
      '<details class="fold" data-key="acct"' + openFold('acct') + '><summary><span>Password を変える</span>' + I.chev + '</summary>' +
      '<form class="setadd" data-form="acct" autocomplete="off" novalidate>' +
      '<div style="display:flex;gap:8px"><input name="newKey" type="password" placeholder="新しい Password(8文字以上)" autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false" maxlength="64"><button type="button" class="btn" data-act="showpw" style="width:auto;white-space:nowrap">表示</button></div>' +
      '<p class="error form-error" role="alert" hidden></p>' +
      '<button class="btn primary" type="submit" data-label="Password を変える">Password を変える</button>' +
      '<p class="hint">この端末は、新しい Password のままで使えます。ほかの端末は、ログアウトして、新しい Password で入れ直してください。</p></form></details>' +
      '</div></div>' +
      '<div class="group"><h2>現在の設定値</h2><div class="rows">' +
      '<div><span>幼虫として数える状態</span><span class="muted">' + esc((CFG.ACTIVE_LARVA_STATES || []).join('・') || '—') + '</span></div>' +
      '<div><span>成虫として数える状態</span><span class="muted">' + esc((CFG.ACTIVE_ADULT_STATES || []).join('・') || '—') + '</span></div>' +
      '</div><p class="small muted">アプリの設定ファイル(config.js)の値です。変えるときは、アプリを更新します。</p></div>' +
      '<div class="group"><h2>接続</h2><div class="rows">' +
      '<div><span>スプレッドシート</span><span><span class="dot" style="background:' + (S.status === 'ok' ? 'var(--teal)' : 'var(--alert)') + '"></span>' + (S.status === 'ok' ? '接続済み' : '前回のデータ') + '</span></div>' +
      '<div><span>最終更新</span><span class="muted">' + esc(fmtTime(S.updatedAt)) + '</span></div>' +
      '<button data-act="refresh"><span>いま読み込み直す</span>' + I.refresh + '</button>' +
      '<button data-act="logout" style="color:var(--text)"><span>ログアウト(この端末の Password を消す)</span>' + I.chev + '</button>' +
      '</div></div>' +
      '<p class="small muted">バージョン ' + esc(CFG.APP_VERSION || '') + '</p>' +
      '</main>' + nav('settings');
  }

  /* ---------- 読み込み中・エラー ---------- */
  function viewLoading() {
    return '<main class="screen no-nav"><div class="head"><div><h1>クワガタ管理</h1></div></div><div class="loading"><span class="spin"></span>読み込んでいます…</div></main>';
  }
  function viewError() {
    return '<main class="screen no-nav"><div class="head"><div><h1>クワガタ管理</h1></div></div>' +
      '<p class="error" role="alert">' + esc(S.errorText || '読み込めませんでした。') + '</p>' +
      '<button class="btn primary block" data-act="refresh">もう一度読み込む</button>' +
      '<button class="btn block" data-act="logout">ログインし直す</button></main>';
  }

  /* ---------- 記録(書き込み) ---------- */
  var OPNAME = { exchange: '交換', weight: '体重', move: '置き場所の変更' };

  function p2(n) { return ('0' + n).slice(-2); }
  function todayStr() { var d = new Date(); return d.getFullYear() + '-' + p2(d.getMonth() + 1) + '-' + p2(d.getDate()); }
  function recent() { try { return JSON.parse(store.get(LS.recent) || '{}') || {}; } catch (e) { return {}; } }
  function saveRecent(o) { var r = recent(); for (var k in o) { if (o[k] !== '' && o[k] != null) r[k] = o[k]; } store.set(LS.recent, JSON.stringify(r)); }
  function larvaById(id) { return S.data.larvae.filter(function (x) { return x.id === id; })[0]; }
  function query() {
    var h = (location.hash || '').replace(/^#/, ''), i = h.indexOf('?'), q = {};
    if (i < 0) return q;
    h.slice(i + 1).split('&').forEach(function (kv) {
      var p = kv.split('=');
      if (p[0]) { try { q[decodeURIComponent(p[0])] = decodeURIComponent((p[1] || '').replace(/\+/g, ' ')); } catch (e) { /* 無視 */ } }
    });
    return q;
  }
  /* 選択肢。items は文字列、または [値, 表示] */
  function options(items, sel, blank) {
    return (blank ? '<option value="">' + esc(blank) + '</option>' : '') + items.map(function (it) {
      var v = Array.isArray(it) ? it[0] : it, l = Array.isArray(it) ? it[1] : it;
      return '<option value="' + esc(v) + '"' + (String(v) === String(sel) ? ' selected' : '') + '>' + esc(l) + '</option>';
    }).join('');
  }
  function lab(label, inner, hint) { return '<label>' + esc(label) + inner + (hint ? '<span class="hint">' + esc(hint) + '</span>' : '') + '</label>'; }
  function sel(name, items, val, blank, attrs) { return '<select name="' + name + '"' + (attrs || '') + '>' + options(items, val, blank) + '</select>'; }
  function inp(name, type, val, attrs) { return '<input name="' + name + '" type="' + type + '" value="' + esc(val == null ? '' : val) + '"' + (attrs || '') + '>'; }

  function reqId() {
    if (!S.reqId) S.reqId = 'r' + Date.now().toString(36) + Math.random().toString(36).slice(2, 10);
    return S.reqId;
  }

  var toastTimer = null;
  function showToast(msg) {
    var el = document.getElementById('toast');
    if (!el) { el = document.createElement('div'); el.id = 'toast'; el.setAttribute('role', 'status'); document.body.appendChild(el); }
    el.textContent = msg; el.className = 'show';
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { el.className = ''; }, 3800);
  }

  /* ----- 直前の記録の取り消し(交換・体重・置き場所だけ) ----- */
  function lastUndo() {
    try {
      var u = JSON.parse(store.get(LS.undo) || 'null');
      return u && u.undo && u.undo.entries && u.undo.entries.length && Date.now() - u.t < 7 * 86400000 ? u : null;
    } catch (e) { return null; }
  }
  function undoCard() {
    var u = lastUndo();
    if (!u) return '';
    var d = new Date(u.t);
    return '<div class="group"><h2>直前の記録</h2><section class="card">' +
      '<p style="margin:0">' + esc(u.text) + '</p>' +
      '<p class="small muted" style="margin:4px 0 10px">' + fmtTime(d) + ' に記録</p>' +
      '<button type="button" class="btn block" data-act="undo">この記録を取り消す</button>' +
      '<p class="hint" style="margin-top:8px">シートの行を空にします。置き場所は、元の場所に戻します。シートで直接直した行は、取り消せません。</p>' +
      '</section></div>';
  }
  /* 設定の変更(ボタンから直接)。成功したら読み直して、開いていた項目はそのまま */
  function settingAction(btn, op, data, confirmText, okMsg) {
    var url = endpointUrl(), key = store.get(LS.key);
    if (!url || !key) return;
    if (confirmText && !window.confirm(confirmText)) return;
    btn.disabled = true;
    var rid = 's' + Date.now().toString(36) + Math.random().toString(36).slice(2, 10);
    fetch(url, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify({ user: store.get(LS.user) || '', key: key, action: 'write', op: op, reqId: rid, data: data }) })
      .then(function (r) { return r.json(); }).then(function (d) {
        if (d && d.ok) {
          S.open = [].slice.call(document.querySelectorAll('details.fold[open]')).map(function (x) { return x.getAttribute('data-key'); });
          showToast(okMsg);
          load().then(function () { render(true); });
          return;
        }
        btn.disabled = false;
        if (d && d.error === 'unauthorized') { store.del(LS.key); S.data = null; S.status = 'nokey'; S.loginError = 'ID か Password が違います。もう一度入れてください。'; render(true); return; }
        showToast(d && d.error === 'invalid' && d.message ? d.message : 'サーバーでエラーが出ました。シートを確かめてください。');
      }).catch(function () { btn.disabled = false; showToast('通信が途切れました。もう一度試してください。'); });
  }

  function doUndo(btn) {
    var u = lastUndo(), url = endpointUrl(), key = store.get(LS.key);
    if (!u || !url || !key) return;
    if (!window.confirm(u.text + '\nこの記録を取り消します(シートの行を空にします)。よろしいですか?')) return;
    if (!u.rid) { u.rid = 'u' + Date.now().toString(36) + Math.random().toString(36).slice(2, 10); store.set(LS.undo, JSON.stringify(u)); }
    btn.disabled = true; btn.textContent = '取り消しています…';
    var back = function () { btn.disabled = false; btn.textContent = 'この記録を取り消す'; };
    fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({ user: store.get(LS.user) || '', key: key, action: 'write', op: 'undo', reqId: u.rid, data: u.undo })
    }).then(function (r) { return r.json(); }).then(function (d) {
      if (d && d.ok) {
        store.del(LS.undo);
        var r = d.result || {};
        showToast(r.count ? '取り消しました(' + r.count + ' 件)。' : 'すでに取り消されています。');
        load().then(function () { render(true); });
        return;
      }
      back();
      if (d && d.error === 'unauthorized') { store.del(LS.key); S.data = null; S.status = 'nokey'; S.loginError = 'ID か Password が違います。もう一度入れてください。'; render(true); return; }
      showToast(d && d.error === 'invalid' && d.message ? d.message : 'サーバーでエラーが出ました。シートを確かめてください。');
    }).catch(function () { back(); showToast('通信が途切れました。もう一度押しても、二重には処理されません。'); });
  }

  /* ----- 記録の行を消す(入力のセルだけ空にする。行は残る) ----- */
  function rowDelete(btn) {
    var kind = btn.getAttribute('data-kind'), id = btn.getAttribute('data-id'), row = Number(btn.getAttribute('data-row'));
    var url = endpointUrl(), key = store.get(LS.key), old;
    try { old = JSON.parse(btn.getAttribute('data-old')); } catch (x) { return; }
    if (!url || !key) return;
    var what = kind === 'ex' ? '交換・体重の記録' : '置き場所の記録';
    var extra = kind === 'mv' ? '\nいちばん新しい記録なら、いまの置き場所は、ひとつ前の記録の場所に戻ります。' : '';
    if (!window.confirm(id + ' の ' + shortDate(old.date) + ' の' + what + 'を消します。あとで元に戻せません。' + extra + '\nよろしいですか?')) return;
    btn.disabled = true;
    var rid = 'x' + Date.now().toString(36) + Math.random().toString(36).slice(2, 10);
    fetch(url, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify({ user: store.get(LS.user) || '', key: key, action: 'write', op: kind === 'ex' ? 'exchange_delete' : 'move_delete', reqId: rid, data: { row: row, id: id, old: old } }) })
      .then(function (r) { return r.json(); }).then(function (d) {
        if (d && d.ok) { showToast('消しました。'); load().then(function () { location.hash = '#/larva/' + encodeURIComponent(id); render(true); }); return; }
        btn.disabled = false;
        if (d && d.error === 'unauthorized') { store.del(LS.key); S.data = null; S.status = 'nokey'; S.loginError = 'ID か Password が違います。もう一度入れてください。'; render(true); return; }
        showToast(d && d.error === 'invalid' && d.message ? d.message : d && d.error === 'unknown_op' ? '窓口がまだ対応していません(Apps Script のバージョン8以降が必要です)。' : 'サーバーでエラーが出ました。シートを確かめてください。');
      }).catch(function () { btn.disabled = false; showToast('通信が途切れました。もう一度押しても、二重には処理されません。'); });
  }

  /* ----- メニュー ----- */
  function viewRecMenu() {
    var n = S.sel.length;
    function row(op, label) {
      return '<button data-act="start" data-v="' + op + '"><span>' + label + '</span><span style="display:flex;align-items:center;gap:6px"><span class="muted small">個体を選ぶ</span>' + I.chev + '</span></button>';
    }
    function lk(href, label) { return '<a href="' + href + '"><span>' + label + '</span>' + I.chev + '</a>'; }
    return '<main class="screen">' +
      '<div class="head"><div><h1>記録</h1><span class="sub">スプレッドシートに書き込みます</span></div></div>' + notice() +
      '<div class="group"><h2>幼虫の記録(個体を選んでから)</h2><div class="rows">' +
      row('exchange', '交換') + row('move', '置き場所の変更') + '</div>' +
      (n ? '<p class="small muted">選択中: ' + n + ' 頭(' + esc(S.sel.slice(0, 3).join('、')) + (n > 3 ? ' ほか' : '') + ')</p>' : '') + '</div>' +
      '<div class="group"><h2>登録</h2><div class="rows">' +
      lk('#/new/larvae', '幼虫を登録(割出)') + lk('#/new/adult', '成虫を登録') + lk('#/new/set', '産卵セットを登録') + '</div></div>' +
      undoCard() +
      '</main>' + nav('rec');
  }

  /* ----- 交換・体重・置き場所 ----- */
  function targetRows(op, dr) {
    return S.sel.map(function (id) {
      var l = larvaById(id);
      if (!l) return '';
      var meta = [l.bottle, l.place, l.refDate ? '前回 ' + shortDate(l.refDate) : ''].filter(Boolean).join(' · ');
      return '<div class="rowline" data-id="' + esc(id) + '"><div class="rl-main"><b>' + esc(id) + '</b><span class="small muted">' + esc(meta) + '</span></div>' +
        (op === 'move' ? '' : '<input class="w" name="w" inputmode="decimal" autocomplete="off" placeholder="体重 g" value="' + esc(dr && dr.w && dr.w[id] != null ? dr.w[id] : '') + '" aria-label="' + esc(id) + ' の体重">') +
        '<button type="button" class="icon-btn sm" data-act="unsel" data-v="' + esc(id) + '" aria-label="' + esc(id) + ' を外す">×</button></div>';
    }).join('');
  }

  /* 「個体を追加・変更」で一覧へ行って戻っても、入力した体重・日付などを残す(30分) */
  function saveDraft() {
    var form = document.querySelector('form[data-form="rec"]');
    if (!form) return;
    var w = (S.draft && S.draft.w) || {}, f = {};
    [].slice.call(form.querySelectorAll('.rowline')).forEach(function (r) {
      var i = r.querySelector('input.w');
      if (i) w[r.getAttribute('data-id')] = i.value;
    });
    ['date', 'medium', 'cc', 'place', 'note'].forEach(function (k) { if (form.elements[k]) f[k] = form.elements[k].value; });
    S.draft = { op: form.getAttribute('data-op'), t: Date.now(), w: w, f: f };
  }
  function draftFor(op) { return S.draft && S.draft.op === op && Date.now() - S.draft.t < 1800000 ? S.draft : null; }

  function viewRecForm(op) {
    if (!OPNAME[op]) return viewRecMenu();
    var D = S.data, rc = recent(), dr = draftFor(op), df = dr ? dr.f : {};
    S.sel = S.sel.filter(function (id) { var l = larvaById(id); return l && isActiveLarva(l); });
    var fields = lab('日付', inp('date', 'date', df.date || todayStr(), ' required'));
    if (op === 'exchange') {
      fields += lab('菌糸', sel('medium', D.raw.media || [], df.medium || rc.medium, '選んでください', ' required')) +
        lab('容量(cc)', sel('cc', D.raw.capacities || [], df.cc || rc.cc, '選んでください', ' required'));
    }
    if (op === 'move') fields += lab('置き場所', sel('place', D.places, df.place || '', '選んでください', ' required'));
    fields += lab('備考(任意)', inp('note', 'text', df.note || '', ' maxlength="200"'));
    var hintTop = op === 'exchange' ? '体重はあとで入れても構いません(空欄でも記録できます)。' : op === 'weight' ? '体重を、すべての個体に入れてください。' : '';
    var n = S.sel.length;
    return '<main class="screen no-nav">' + backBar('#/rec', OPNAME[op] + 'を記録') + notice() +
      '<div><h1 style="font-size:24px">' + (op === 'move' ? '置き場所を変更' : OPNAME[op] + 'を記録') + '</h1></div>' +
      '<form class="form" data-form="rec" data-op="' + op + '" autocomplete="off" novalidate>' +
      '<section class="card"><div class="section-title"><b>対象の個体</b><span class="small muted">' + n + ' 頭</span></div>' +
      (n ? '<div class="rowlines">' + targetRows(op, dr) + '</div>' : '<p class="small muted">個体が選ばれていません。</p>') +
      '<button type="button" class="btn block" style="margin-top:10px" data-act="pick">' + (n ? '個体を追加・変更する' : '一覧から個体を選ぶ') + '</button></section>' +
      fields + (hintTop ? '<p class="small muted">' + hintTop + '</p>' : '') +
      '<p class="error form-error" role="alert" hidden></p>' +
      '<button class="btn primary block" type="submit" data-label="記録する">記録する</button>' +
      '</form></main>';
  }

  function collectRec(form) {
    var op = form.getAttribute('data-op');
    var rows = [].slice.call(form.querySelectorAll('.rowline'));
    var ids = rows.map(function (r) { return r.getAttribute('data-id'); });
    if (!ids.length) throw new Error('個体を選んでください。');
    var weights = rows.map(function (r) { var i = r.querySelector('input.w'); return i ? i.value.trim().replace(',', '.') : ''; });
    var el = form.elements;
    var data = { date: el.date.value, note: el.note.value.trim() };
    if (!data.date) throw new Error('日付を入れてください。');
    if (op === 'exchange') {
      if (!el.medium.value) throw new Error('菌糸を選んでください。');
      if (!el.cc.value) throw new Error('容量を選んでください。');
      data.medium = el.medium.value; data.cc = el.cc.value;
      data.items = ids.map(function (id, i) { return { id: id, weight: weights[i] }; });
    } else if (op === 'weight') {
      for (var i = 0; i < ids.length; i++) { if (weights[i] === '') throw new Error(ids[i] + ' の体重を入れてください。'); }
      data.items = ids.map(function (id, i) { return { id: id, weight: weights[i] }; });
    } else {
      if (!el.place.value) throw new Error('置き場所を選んでください。');
      data.place = el.place.value; data.ids = ids;
    }
    return { op: op, data: data, n: ids.length };
  }

  function collectLstate(form) {
    var st = form.elements.state.value, id = form.getAttribute('data-id');
    if (!st) throw new Error('状態を選んでください。');
    if ((st === '死亡' || st === '譲渡') && !window.confirm(id + ' を「' + st + '」にします。一覧から外れます(あとで状態を戻せます)。よろしいですか?')) throw new Error('やめました。');
    return { op: 'larva_state', data: { id: id, state: st } };
  }
  function collectSetting(form) {
    var op = form.getAttribute('data-op'), el = form.elements, v = function (n) { return el[n] ? String(el[n].value).trim() : ''; };
    if (op === 'setting_add') {
      var list = form.getAttribute('data-list'), d = { list: list };
      if (list === 'bloodlines') { d.code = v('code'); d.meaning = v('meaning'); if (!d.code) throw new Error('コードを入れてください。'); }
      else if (list === 'species') {
        d.code = v('code');
        if (el.name) { d.name = v('name'); d.latin = v('latin'); if (!d.code || !d.name) throw new Error('コードと和名を入れてください。'); }
        else if (!d.code) throw new Error('足す種を選んでください。');
      }
      else if (list === 'lines') { d.code = v('code'); d.sp = v('sp'); d.desc = v('desc'); d.note = v('note'); if (!d.code) throw new Error('ライン記号を入れてください。'); if (!d.sp) throw new Error('種を選んでください。'); }
      else { d.value = v('value'); if (!d.value) throw new Error('入れてください。'); }
      return { op: op, data: d };
    }
    if (op === 'setting_threshold') {
      var lo = v('lower').replace(',', '.'), up = v('upper').replace(',', '.');
      if (lo === '' || up === '') throw new Error('下限と上限を入れてください。');
      return { op: op, data: { place: form.getAttribute('data-place'), lower: lo, upper: up } };
    }
    if (op === 'split_wait') {
      var sp = form.getAttribute('data-sp'), du = v('due'), la = v('late');
      if (du === '' || la === '') throw new Error('割出と遅れの日数を入れてください。');
      return { op: op, data: { sp: sp, due: du, late: la, ex: v('ex') } };
    }
    var key = form.getAttribute('data-key');
    if (key === 'interval' && v('value') === '') throw new Error('時間を入れてください。');
    return { op: 'setting_value', data: { key: key, value: v('value') } };
  }

  function collectAstate(form) {
    var st = form.elements.state.value;
    if (!st) throw new Error('状態を選んでください。');
    return { op: 'adult_state', data: { id: form.getAttribute('data-id'), state: st } };
  }

  function sameVal(a, b) { return String(a == null ? '' : a).trim() === String(b == null ? '' : b).trim(); }
  function collectExedit(form) {
    var el = form.elements, old = JSON.parse(form.getAttribute('data-old')), id = form.getAttribute('data-id'), wonly = form.getAttribute('data-wonly') === '1';
    var nw = { date: el.date.value, medium: wonly ? '' : el.medium.value, cc: wonly ? '' : el.cc.value, weight: el.weight.value.trim().replace(',', '.'), note: el.note.value.trim() };
    if (!nw.date) throw new Error('日付を入れてください。');
    if (!wonly) {
      if (!nw.medium) throw new Error('菌糸を選んでください。');
      if (!nw.cc) throw new Error('容量を選んでください。');
    }
    if (wonly && nw.weight === '') throw new Error('体重を入れてください。(消したいときは「この行を消す」)');
    if (nw.weight !== '' && !(Number(nw.weight) > 0)) throw new Error('体重は、0 より大きい数字で入れてください。');
    if (nw.date === dateInput(old.date) && sameVal(nw.medium, old.medium) && sameVal(nw.cc, old.cc) &&
      (nw.weight === '' ? old.weight == null : Number(nw.weight) === old.weight) && sameVal(nw.note, old.note)) throw new Error('変わっていません。');
    return { op: 'exchange_edit', data: { row: Number(form.getAttribute('data-row')), id: id, old: old, 'new': nw }, id: id };
  }
  function collectMvedit(form) {
    var el = form.elements, old = JSON.parse(form.getAttribute('data-old')), id = form.getAttribute('data-id');
    var nw = { date: el.date.value, place: el.place.value, note: el.note.value.trim() };
    if (!nw.date) throw new Error('日付を入れてください。');
    if (!nw.place) throw new Error('置き場所を選んでください。');
    if (nw.date === dateInput(old.date) && sameVal(nw.place, old.place) && sameVal(nw.note, old.note)) throw new Error('変わっていません。');
    return { op: 'move_edit', data: { row: Number(form.getAttribute('data-row')), id: id, old: old, 'new': nw }, id: id };
  }

  /* ----- 登録 ----- */
  function speciesItems() { return (S.data.raw.species || []).map(function (s) { return [s.code, s.name]; }); }
  function linesFor(sp) { return S.data.lines.filter(function (l) { return !sp || !l.sp || l.sp === sp; }).map(function (l) { return [l.code, l.code + (l.desc ? ' · ' + l.desc : '')]; }); }
  function setsFor(sp) { return S.data.sets.filter(function (s) { return s.sp === sp; }).map(function (s) { return [s.id, s.id + ' · ' + s.m + ' × ' + s.f]; }); }
  function adultSize(id) { var a = S.data.adults.filter(function (x) { return x.id === id; })[0]; return a && a.size != null ? a.size : ''; }
  function parentsFor(sp, sex) {
    return S.data.adults.filter(function (a) { return a.sp === sp && a.sex === sex && a.state === '親種'; })
      .map(function (a) { return [a.id, a.id + (a.size != null ? ' · ' + g1(a.size) + ' mm' : '')]; });
  }
  function yy(dateStr) { var m = /^(\d{4})/.exec(dateStr || ''); return m ? String(Number(m[1]) % 100) : ''; }

  function viewNewLarvae(q) {
    var D = S.data, rc = recent();
    var set = q.set ? D.sets.filter(function (s) { return s.id === q.set; })[0] : null;
    var sp = set ? set.sp : ((D.raw.species || [])[0] || {}).code || '';
    var split = set && set.split ? set.split.replace(/\//g, '-') : todayStr();
    var lineIds = linesFor(sp).map(function (x) { return x[0]; });
    var line = set && lineIds.indexOf(set.lineIdea) >= 0 ? set.lineIdea : '';
    var pm = set ? adultSize(set.m) : '', pf = set ? adultSize(set.f) : '';
    return '<main class="screen no-nav">' + backBar('#/rec', '幼虫を登録') + notice() +
      '<div><h1 style="font-size:24px">幼虫を登録(割出)</h1><p class="small muted" style="margin-top:4px">頭数ぶん、まとめて登録します。ID はシートが付けます。</p></div>' +
      '<form class="form" data-form="new" data-op="add_larvae" autocomplete="off" novalidate>' +
      lab('種', sel('sp', speciesItems(), sp, '', ' data-change="lv-sp" required')) +
      lab('産卵セット(あれば)', sel('setId', setsFor(sp), set ? set.id : '', '(なし)', ' data-change="lv-set"')) +
      lab('ライン', sel('line', linesFor(sp), line, '選んでください', ' required'), 'ライン一覧にないときは、シートの「ライン」に先に足してください。') +
      lab('割出日', inp('split', 'date', split, ' data-change="lv-split" required')) +
      lab('年(下2桁)', inp('year', 'number', yy(split), ' inputmode="numeric" min="0" max="99" required')) +
      lab('頭数', inp('count', 'number', '1', ' inputmode="numeric" min="1" max="30" required')) +
      lab('置き場所', sel('place', D.places, rc.place, '選んでください', ' required')) +
      lab('菌糸', sel('medium', D.raw.media || [], rc.medium, '選んでください', ' required')) +
      lab('容量(cc)', sel('cc', D.raw.capacities || [], (D.raw.capacities || []).indexOf(200) >= 0 ? 200 : '', '選んでください', ' required')) +
      lab('親♂ mm(任意)', inp('pm', 'text', pm === '' ? '' : g1(pm), ' inputmode="decimal"')) +
      lab('親♀ mm(任意)', inp('pf', 'text', pf === '' ? '' : g1(pf), ' inputmode="decimal"')) +
      lab('累代(任意)', inp('gen', 'text', '', ' maxlength="20" placeholder="CBF1 など"')) +
      lab('備考(任意)', inp('note', 'text', '', ' maxlength="200"')) +
      '<p class="error form-error" role="alert" hidden></p>' +
      '<button class="btn primary block" type="submit" data-label="登録する">登録する</button></form></main>';
  }

  function viewNewAdult(q) {
    var D = S.data;
    var from = q.from ? larvaById(q.from) : null;
    var sp = from ? from.sp : ((D.raw.species || [])[0] || {}).code || '';
    var larvaItems = D.larvae.filter(isActiveLarva).filter(function (l) { return l.sp === sp; }).map(function (l) { return [l.id, l.id + (l.weight != null ? ' · ' + g1(l.weight) + ' g' : '')]; });
    return '<main class="screen no-nav">' + backBar('#/rec', '成虫を登録') + notice() +
      '<div><h1 style="font-size:24px">成虫を登録</h1><p class="small muted" style="margin-top:4px">購入した成虫、または羽化した幼虫を登録します。ID はシートが付けます。</p></div>' +
      '<form class="form" data-form="new" data-op="add_adult" autocomplete="off" novalidate>' +
      lab('種', sel('sp', speciesItems(), sp, '', ' data-change="ad-sp" required')) +
      lab('元の幼虫(羽化したとき)', sel('fromLarva', larvaItems, from ? from.id : '', '(なし・購入など)', ' data-change="ad-from"'), '選ぶと、その幼虫は「羽化」になります。') +
      lab('性別', sel('sex', ['♂', '♀'], from && from.sex ? from.sex : '', '選んでください', ' required')) +
      lab('血統コード', sel('bloodline', (D.raw.bloodlines || []).map(function (b) { return [b.code, b.code + ' · ' + b.meaning]; }), '', '選んでください', ' required')) +
      lab('産地(任意)', inp('origin', 'text', '', ' maxlength="40" placeholder="大阪府能勢町 など"')) +
      lab('血統(任意)', inp('bname', 'text', '', ' maxlength="40" placeholder="能勢SR など"')) +
      lab('入手元(任意)', inp('source', 'text', '', ' maxlength="100"')) +
      lab('入手日・羽化日(任意)', inp('got', 'date', from ? todayStr() : '')) +
      lab('サイズ mm(任意)', inp('size', 'text', '', ' inputmode="decimal"')) +
      lab('累代(任意)', inp('gen', 'text', from ? from.gen : '', ' maxlength="20" placeholder="CBF1 など"')) +
      lab('状態', sel('state', D.raw.adultStates || ['生存'], from ? '生存' : '親種', '', ' required'), '羽化した個体は「生存」、買った種親は「親種」にしておくと楽です。') +
      lab('備考(任意)', inp('note', 'text', '', ' maxlength="200"')) +
      '<p class="error form-error" role="alert" hidden></p>' +
      '<button class="btn primary block" type="submit" data-label="登録する">登録する</button></form></main>';
  }

  /* 親の選択肢が空のとき、理由を出す(「選んでください」だけで何も出ない、を防ぐ) */
  function parentHint(sp, sex) {
    if (parentsFor(sp, sex).length) return '';
    return '親種の' + sex + '(' + spLabel(sp) + ')がいません。成虫の詳細で、状態を「親種」にしてください。';
  }
  function setParentHints(form) {
    var sp = form.elements.sp.value;
    [['m', '♂'], ['f', '♀']].forEach(function (x) {
      var el = form.elements[x[0]], box = el && el.parentNode;
      if (!box) return;
      var h = box.querySelector('.hint'), msg = parentHint(sp, x[1]);
      if (!h && msg) { h = document.createElement('span'); h.className = 'hint'; box.appendChild(h); }
      if (h) { h.textContent = msg; h.hidden = !msg; }
    });
  }

  function viewNewSet(q) {
    var D = S.data;
    var par = q.parent ? D.adults.filter(function (a) { return a.id === q.parent; })[0] : null;
    var sp = par ? par.sp : ((D.raw.species || [])[0] || {}).code || '';
    return '<main class="screen no-nav">' + backBar('#/rec', '産卵セットを登録') + notice() +
      '<div><h1 style="font-size:24px">産卵セットを登録</h1><p class="small muted" style="margin-top:4px">セット ID とライン案は、シートが付けます。</p></div>' +
      '<form class="form" data-form="new" data-op="add_set" autocomplete="off" novalidate>' +
      lab('種', sel('sp', speciesItems(), sp, '', ' data-change="set-sp" required')) +
      lab('♂親', sel('m', parentsFor(sp, '♂'), par && par.sex === '♂' ? par.id : '', '選んでください', ' required'), parentHint(sp, '♂')) +
      lab('♀親', sel('f', parentsFor(sp, '♀'), par && par.sex === '♀' ? par.id : '', '選んでください', ' required'), parentHint(sp, '♀')) +
      lab('セット日', inp('setDate', 'date', todayStr(), ' required')) +
      lab('割出日(任意)', inp('split', 'date', '')) +
      lab('幼虫数(任意)', inp('count', 'number', '', ' inputmode="numeric" min="0"')) +
      lab('備考(任意)', inp('note', 'text', '', ' maxlength="200"')) +
      '<p class="error form-error" role="alert" hidden></p>' +
      '<button class="btn primary block" type="submit" data-label="登録する">登録する</button></form></main>';
  }

  function collectNew(form) {
    var op = form.getAttribute('data-op'), el = form.elements, v = function (n) { return el[n] ? String(el[n].value).trim() : ''; };
    var dec = function (n) { return v(n).replace(',', '.'); };
    if (op === 'add_larvae') {
      var need = [['sp', '種'], ['line', 'ライン'], ['split', '割出日'], ['year', '年'], ['count', '頭数'], ['place', '置き場所'], ['medium', '菌糸'], ['cc', '容量']];
      for (var i = 0; i < need.length; i++) { if (!v(need[i][0])) throw new Error(need[i][1] + 'を入れてください。'); }
      return { op: op, data: { sp: v('sp'), line: v('line'), year: v('year'), setId: v('setId'), split: v('split'), pm: dec('pm'), pf: dec('pf'), gen: v('gen'), place: v('place'), state: '幼虫', medium: v('medium'), cc: v('cc'), count: v('count'), note: v('note') } };
    }
    if (op === 'add_adult') {
      var need2 = [['sp', '種'], ['sex', '性別'], ['bloodline', '血統コード']];
      for (var j = 0; j < need2.length; j++) { if (!v(need2[j][0])) throw new Error(need2[j][1] + 'を選んでください。'); }
      return { op: op, data: { sp: v('sp'), sex: v('sex'), bloodline: v('bloodline'), bloodName: v('bname'), origin: v('origin'), source: v('source'), got: v('got'), size: dec('size'), gen: v('gen'), state: v('state'), note: v('note'), fromLarva: v('fromLarva') } };
    }
    if (!v('m') || !v('f')) throw new Error('♂親と♀親を選んでください。');
    if (!v('setDate')) throw new Error('セット日を入れてください。');
    return { op: op, data: { sp: v('sp'), m: v('m'), f: v('f'), setDate: v('setDate'), split: v('split'), count: v('count'), note: v('note') } };
  }

  /* 種・セット・幼虫を変えたときの連動(画面を作り直さず、選択肢だけ入れ替える) */
  function setOptions(selectEl, items, val, blank) { if (selectEl) selectEl.innerHTML = options(items, val, blank); }
  function onFormChange(kind, form) {
    var el = form.elements;
    if (kind === 'lv-sp') {
      setOptions(el.line, linesFor(el.sp.value), '', '選んでください');
      setOptions(el.setId, setsFor(el.sp.value), '', '(なし)');
    } else if (kind === 'lv-set') {
      var s = S.data.sets.filter(function (x) { return x.id === el.setId.value; })[0];
      if (s) {
        el.sp.value = s.sp; setOptions(el.line, linesFor(s.sp), '', '選んでください');
        var ids = linesFor(s.sp).map(function (x) { return x[0]; });
        if (ids.indexOf(s.lineIdea) >= 0) el.line.value = s.lineIdea;
        var a = adultSize(s.m), b = adultSize(s.f);
        el.pm.value = a === '' ? '' : g1(a); el.pf.value = b === '' ? '' : g1(b);
        if (s.split) { el.split.value = s.split.replace(/\//g, '-'); el.year.value = yy(el.split.value); }
      }
    } else if (kind === 'lv-split') {
      el.year.value = yy(el.split.value);
    } else if (kind === 'ad-sp') {
      var items = S.data.larvae.filter(isActiveLarva).filter(function (l) { return l.sp === el.sp.value; }).map(function (l) { return [l.id, l.id]; });
      setOptions(el.fromLarva, items, '', '(なし・購入など)');
    } else if (kind === 'ad-from') {
      var l2 = el.fromLarva.value ? larvaById(el.fromLarva.value) : null;
      if (l2) { el.sp.value = l2.sp; if (l2.sex === '♂' || l2.sex === '♀') el.sex.value = l2.sex; if (l2.gen && !el.gen.value) el.gen.value = l2.gen; if (!el.got.value) el.got.value = todayStr(); }
      if (el.state) { var want = l2 ? '生存' : '親種'; if ([].some.call(el.state.options, function (o) { return o.value === want; })) el.state.value = want; }
    } else if (kind === 'set-sp') {
      setOptions(el.m, parentsFor(el.sp.value, '♂'), '', '選んでください');
      setOptions(el.f, parentsFor(el.sp.value, '♀'), '', '選んでください');
      setParentHints(form);
    }
  }

  /* ----- 送信 ----- */
  function formError(form, msg) {
    var e = form.querySelector('.form-error');
    if (!e) return;
    e.textContent = msg || ''; e.hidden = !msg;
    if (msg && e.scrollIntoView) { try { e.scrollIntoView({ block: 'center', behavior: 'smooth' }); } catch (x) { /* 無視 */ } }
  }
  function busy(form, on) {
    var b = form.querySelector('button[type=submit]');
    if (!b) return;
    b.disabled = on;
    b.textContent = on ? '送っています…' : (b.getAttribute('data-label') || '記録する');
  }

  /* 設定の画面には、フォームがいくつもある。フォームごと・内容ごとに reqId を持つ(別のフォームの結果が返らないように) */
  function formReqId(form, job) {
    var fk = form.getAttribute('data-form');
    if (fk !== 'setting' && fk !== 'exedit' && fk !== 'mvedit') return reqId();
    var k = JSON.stringify(job);
    if (form.__ridKey !== k) { form.__ridKey = k; form.__rid = 'f' + Date.now().toString(36) + Math.random().toString(36).slice(2, 10); }
    return form.__rid;
  }

  function submitWrite(form) {
    var url = endpointUrl(), key = store.get(LS.key), job;
    formError(form, '');
    try { var kd = form.getAttribute('data-form'); job = kd === 'rec' ? collectRec(form) : kd === 'astate' ? collectAstate(form) : kd === 'lstate' ? collectLstate(form) : kd === 'setting' ? collectSetting(form) : kd === 'exedit' ? collectExedit(form) : kd === 'mvedit' ? collectMvedit(form) : collectNew(form); }
    catch (err) { formError(form, err.message); return; }
    busy(form, true);
    fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({ user: store.get(LS.user) || '', key: key, action: 'write', op: job.op, reqId: formReqId(form, job), data: job.data })
    }).then(function (r) { return r.json(); }).then(function (d) {
      if (d && d.ok) { S.reqId = null; afterWrite(job, d.result || {}); return; }
      busy(form, false);
      if (d && d.error === 'unauthorized') {
        store.del(LS.key); S.data = null; S.status = 'nokey'; S.loginError = 'ID か Password が違います。もう一度入れてください。'; render(true); return;
      }
      formError(form, d && d.error === 'invalid' && d.message ? d.message : 'サーバーでエラーが出ました。シートを確かめてから、もう一度試してください。');
    }).catch(function () {
      busy(form, false);
      formError(form, '通信が途切れました。もう一度「' + (form.querySelector('button[type=submit]').getAttribute('data-label') || '記録する') + '」を押しても、二重には記録されません。');
    });
  }

  /* Password を変える。成功したら、この端末にも新しい Password を入れ直す(この端末は、そのまま使える) */
  function changePassword(form) {
    var nk = form.elements.newKey.value;
    formError(form, '');
    if (nk.length < 8) { formError(form, 'Password は8文字以上です。'); return; }
    if (nk !== nk.trim()) { formError(form, 'Password の前後に、空白は入れられません。'); return; }
    busy(form, true);
    fetch(endpointUrl(), {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({ user: store.get(LS.user) || '', key: store.get(LS.key), action: 'write', op: 'account_password', reqId: reqId(), data: { newKey: nk } })
    }).then(function (r) { return r.json(); }).then(function (d) {
      busy(form, false);
      if (d && d.ok) {
        store.set(LS.key, nk); form.reset();
        var det = form.closest('details'); if (det) det.open = false;
        showToast('Password を変えました。ほかの端末は、入れ直してください。');
        return;
      }
      if (d && d.error === 'unauthorized') { store.del(LS.key); S.data = null; S.status = 'nokey'; S.loginError = 'ID か Password が違います。もう一度入れてください。'; render(true); return; }
      formError(form, d && d.error === 'invalid' && d.message ? d.message : 'サーバーでエラーが出ました。もう一度試してください。');
    }).catch(function () {
      busy(form, false);
      formError(form, '通信が途切れました。変わったかどうか分からないときは、いまの Password と新しい Password の両方で、ログインを試してください。');
    });
  }

  function afterWrite(job, result) {
    var op = job.op, to = '#/list', msg = '記録しました。';
    if (op !== 'exchange' && op !== 'weight' && op !== 'move') S.draft = null;
    if (op === 'exchange' || op === 'weight' || op === 'move') {
      var n = job.n;
      saveRecent({ medium: job.data.medium, cc: job.data.cc });
      msg = n + ' 頭の' + (op === 'move' ? '置き場所を変更しました。' : OPNAME[op] + 'を記録しました。');
      if (result.undo) {
        var who = (job.data.ids || (job.data.items || []).map(function (x) { return x.id; })).slice(0, 2).join('、');
        store.set(LS.undo, JSON.stringify({ t: Date.now(), text: OPNAME[op] + ' ' + n + ' 頭(' + who + (n > 2 ? ' ほか' : '') + ')', undo: result.undo }));
      }
      S.draft = null;
      S.sel = []; F.select = false; F.tab = 'larva';
    } else if (op === 'add_larvae') {
      saveRecent({ medium: job.data.medium, cc: job.data.cc, place: job.data.place });
      var ids = result.ids || [];
      msg = (result.count || ids.length) + ' 頭を登録しました(' + (ids[0] || '') + (ids.length > 1 ? ' ほか' : '') + ')。';
      F.tab = 'larva'; F.ended = false; F.place = ''; F.q = '';
    } else if (op === 'add_adult') {
      to = '#/adult/' + encodeURIComponent(result.id || ''); msg = (result.id || '成虫') + ' を登録しました。';
    } else if (op.indexOf('setting_') === 0 || op === 'split_wait') {
      to = '#/settings';
      msg = op === 'split_wait' ? '割出の目安を保存しました。' : op === 'setting_add' ? '足しました。' : op === 'setting_threshold' ? '温度を保存しました。' :
        (job.data.key === 'email' ? (result.set ? 'メールアドレスを保存しました。' : 'メールアドレスを消しました。') : '保存しました。');
      S.open = [].slice.call(document.querySelectorAll('details.fold[open]')).map(function (x) { return x.getAttribute('data-key'); });
    } else if (op === 'larva_state') {
      to = '#/larva/' + encodeURIComponent(result.id || ''); msg = (result.id || '幼虫') + ' の状態を「' + (result.state || '') + '」にしました。';
      F.tab = 'larva';
    } else if (op === 'adult_state') {
      to = '#/adult/' + encodeURIComponent(result.id || ''); msg = (result.id || '成虫') + ' の状態を「' + (result.state || '') + '」にしました。';
    } else if (op === 'add_set') {
      to = '#/set/' + encodeURIComponent(result.id || ''); msg = (result.id || '産卵セット') + ' を登録しました。';
    } else if (op === 'exchange_edit' || op === 'move_edit') {
      to = '#/larva/' + encodeURIComponent(job.id || ''); msg = '直しました。';
      S.reqId = null;
    }
    showToast(msg);
    load().then(function () { location.hash = to; render(true); });
  }

  /* ---------- ルーティング ---------- */
  function route() {
    var h = (location.hash || '#/').replace(/^#/, '');
    var parts = h.split('?')[0].split('/').filter(Boolean).map(function (p) { try { return decodeURIComponent(p); } catch (e) { return p; } });
    return parts;
  }

  function formDirty(app) {
    var sels = app.querySelectorAll('form[data-form] select');
    for (var i = 0; i < sels.length; i++) {
      var o = sels[i].options[sels[i].selectedIndex];
      if (o && !o.defaultSelected) return true;
    }
    return false;
  }

  var lastKey = '';
  function render(force) {
    var app = document.getElementById('app');
    var r = route(), html, navKey = r[0] || 'home';
    if (r[0] !== 'scan') scanStop();
    else if (SC.on && force !== true && app.querySelector('#scanv')) return;
    // 入力中の記録画面は、バックグラウンドの読み込み完了では作り直さない(入力が消えるため)
    if (force !== true && S.data && ((r[0] === 'rec' && r[1]) || r[0] === 'new' || r[0] === 'edit') && app.querySelector('form[data-form]')) return;
    // 個体の画面は、状態の選択を変えかけているときだけ、作り直さない
    if (force !== true && S.data && (r[0] === 'larva' || r[0] === 'adult') && formDirty(app)) return;

    if (r[0] === 'pub') {
      var pu = r[1] || '', pid = r[2] || '';
      if (!S.pub || S.pub.key !== pu + '/' + pid) loadPub(pu, pid);
      html = viewPub(pu, pid);
    }
    else if (S.status === 'nokey') html = viewLogin();
    else if (r[0] === 'scan') html = viewScan();
    else if (!S.data) html = S.status === 'error' ? viewError() : viewLoading();
    else if (r[0] === 'item') {
      var id = (r[1] || '').toLowerCase(), D = S.data, to = null;
      D.larvae.some(function (x) { if (x.id.toLowerCase() === id) { to = link('larva', x.id); return true; } });
      if (!to) D.adults.some(function (x) { if (x.id.toLowerCase() === id) { to = link('adult', x.id); return true; } });
      if (!to) D.sets.some(function (x) { if (x.id.toLowerCase() === id) { to = link('set', x.id); return true; } });
      if (to) { location.replace(to); return; }
      html = notFound(r[1] || '', 'list');
    }
    else if (r[0] === 'list') html = viewList();
    else if (r[0] === 'lines') html = viewLines();
    else if (r[0] === 'larva') html = viewLarva(r[1] || '');
    else if (r[0] === 'adult') html = viewAdult(r[1] || '');
    else if (r[0] === 'set') html = viewSet(r[1] || '');
    else if (r[0] === 'temp') html = viewTemp();
    else if (r[0] === 'settings') html = viewSettings();
    else if (r[0] === 'edit') html = viewEdit(r[1], r[2] || '', r[3] || '');
    else if (r[0] === 'rec') html = r[1] ? viewRecForm(r[1]) : viewRecMenu();
    else if (r[0] === 'new') html = r[1] === 'larvae' ? viewNewLarvae(query()) : r[1] === 'adult' ? viewNewAdult(query()) : r[1] === 'set' ? viewNewSet(query()) : viewRecMenu();
    else html = viewHome();

    app.innerHTML = html;
    if (r[0] === 'scan') setTimeout(scanStart, 0);
    var key = navKey + '/' + (r[1] || '');
    if (key !== lastKey) { window.scrollTo(0, 0); lastKey = key; S.reqId = null; }
  }

  /* ---------- 操作 ---------- */
  document.addEventListener('click', function (e) {
    var t = e.target.closest ? e.target.closest('[data-act]') : null;
    if (!t) return;
    var act = t.getAttribute('data-act'), v = t.getAttribute('data-v');
    if (act === 'pubretry') { e.preventDefault(); S.pub = null; render(true); return; }
    if (act === 'refresh') {
      e.preventDefault();
      TR.series = {}; TR.cur = null; ACC = {};
      load().then(function () {
        if (S.status === 'ok') showToast('更新しました ' + fmtTime(S.updatedAt));
        else if (S.status === 'offline') showToast('読み込めませんでした。前回のデータを表示しています。');
        else if (S.status === 'error') showToast('読み込めませんでした。');
      });
    }
    else if (act === 'accretry') { e.preventDefault(); delete ACC[t.getAttribute('data-id')]; render(true); }
    else if (act === 'goscan') { e.preventDefault(); location.hash = '#/scan'; }
    else if (act === 'scanid') { e.preventDefault(); var si = document.getElementById('scanid'); if (!si || !scanGo(si.value)) scanMsg('ID を確かめてください(英数字とハイフン)。', true); }
    else if (act === 'trange') { e.preventDefault(); TR.range = v; TR.cur = null; render(); }
    else if (act === 'tplace') { e.preventDefault(); TR.hide[v] = !TR.hide[v]; TR.cur = null; render(); }
    else if (act === 'tretry') { e.preventDefault(); ensureSeries(true); render(); }
    else if (act === 'tab') { F.tab = v; F.place = ''; F.astate = ''; F.q = ''; F.select = false; if (t.tagName !== 'A') { e.preventDefault(); render(); } else { setTimeout(render, 0); } }
    else if (act === 'place') { F.place = v; render(); }
    else if (act === 'astate') { F.astate = v; render(); }
    else if (act === 'sp') { F.sp = v; render(); }
    else if (act === 'line') { e.preventDefault(); F.tab = 'larva'; F.sp = ''; F.place = ''; F.astate = ''; F.select = false; F.ended = false; F.q = v; location.hash = '#/list'; }
    else if (act === 'ended') { F.ended = !F.ended; render(); }
    else if (act === 'undo') { e.preventDefault(); doUndo(t); }
    else if (act === 'rowdel') { e.preventDefault(); rowDelete(t); }
    else if (act === 'setdel') { e.preventDefault(); settingAction(t, 'setting_remove', { list: t.getAttribute('data-list'), key: v }, '「' + v + '」を消します。よろしいですか?', '消しました。'); }
    else if (act === 'splitdel') { e.preventDefault(); settingAction(t, 'split_wait', { sp: v, remove: true }, v + ' の行を消します。よろしいですか?', '消しました。'); }
    else if (act === 'thdel') { e.preventDefault(); settingAction(t, 'setting_threshold', { place: v, remove: true }, v + ' の温度設定を消します。よろしいですか?', '温度設定を消しました。'); }
    else if (act === 'recoveryon') { e.preventDefault(); settingAction(t, 'setting_value', { key: 'recovery_on', value: v }, '', '戻ったらお知らせを ' + v + ' にしました。'); }
    else if (act === 'mailon') { e.preventDefault(); settingAction(t, 'setting_value', { key: 'mail_on', value: v }, '', '温度の警告メールを ' + v + ' にしました。'); }
    else if (act === 'start' || act === 'pick') { e.preventDefault(); if (act === 'pick') saveDraft(); else S.draft = null; F.select = true; F.tab = 'larva'; F.q = ''; location.hash = '#/list'; render(true); }
    else if (act === 'selmode') { F.select = !F.select; render(); }
    else if (act === 'toggle') { var ti = S.sel.indexOf(v); if (ti >= 0) S.sel.splice(ti, 1); else S.sel.push(v); refreshSelectUI(); }
    else if (act === 'selclear') { S.sel = []; refreshSelectUI(); }
    else if (act === 'showpw') {
      var pi = t.parentNode.querySelector('input'); var shown = pi.type === 'text';
      pi.type = shown ? 'password' : 'text'; t.textContent = shown ? '表示' : '隠す';
    }
    else if (act === 'selall') {
      var vis = filteredLarvae().filter(isActiveLarva).map(function (x) { return x.id; });
      var all = vis.every(function (id) { return S.sel.indexOf(id) >= 0; });
      if (all) S.sel = S.sel.filter(function (id) { return vis.indexOf(id) < 0; });
      else vis.forEach(function (id) { if (S.sel.indexOf(id) < 0) S.sel.push(id); });
      if (S.sel.length > 80) { S.sel = S.sel.slice(0, 80); showToast('一度に選べるのは 80 頭までです。'); }
      refreshSelectUI();
    }
    else if (act === 'go') { if (S.sel.length) { F.select = false; location.hash = '#/rec/' + v; } }
    else if (act === 'quick') { S.draft = null; S.sel = [t.getAttribute('data-id')]; location.hash = '#/rec/' + v; }
    else if (act === 'unsel') {
      S.sel = S.sel.filter(function (id) { return id !== v; });
      [].slice.call(document.querySelectorAll('.rowline')).forEach(function (r) { if (r.getAttribute('data-id') === v) r.parentNode.removeChild(r); });
      var cnt = document.querySelector('.section-title .muted'); if (cnt) cnt.textContent = S.sel.length + ' 頭';
    }
    else if (act === 'theme') { store.set(LS.theme, v); applyTheme(); render(); }
    else if (act === 'logout') {
      if (window.confirm('ログアウトします。この端末に保存した Password とデータを消します。よろしいですか?')) {
        store.del(LS.key); store.del(LS.url); store.del(LS.cache);
        S.data = null; S.status = 'nokey'; S.loginError = ''; location.hash = '#/'; render();
      }
    }
  });

  document.addEventListener('input', function (e) {
    if (e.target && e.target.getAttribute && e.target.getAttribute('data-input') === 'q') {
      F.q = e.target.value;
      var box = document.getElementById('list-results');
      if (box) box.innerHTML = listResults();
    }
  });
  document.addEventListener('change', function (e) {
    var ch = e.target && e.target.getAttribute ? e.target.getAttribute('data-change') : null;
    if (!ch) return;
    if (ch === 'sort') {
      if (F.tab === 'adult') F.asort = e.target.value; else F.sort = e.target.value;
      var box = document.getElementById('list-results');
      if (box) box.innerHTML = listResults();
    } else if (e.target.form) {
      onFormChange(ch, e.target.form);
    }
  });
  document.addEventListener('submit', function (e) {
    var f = e.target;
    var kind = f && f.getAttribute ? f.getAttribute('data-form') : null;
    if (kind === 'rec' || kind === 'new' || kind === 'astate' || kind === 'lstate' || kind === 'setting' || kind === 'exedit' || kind === 'mvedit') { e.preventDefault(); submitWrite(f); return; }
    if (kind === 'acct') { e.preventDefault(); changePassword(f); return; }
    if (kind !== 'login') return;
    e.preventDefault();
    var url = str(f.elements.url.value), key = f.elements.key.value, user = str(f.elements.user.value);
    if (!url && CFG.DEFAULT_URL) url = CFG.DEFAULT_URL;
    if (!/^https:\/\/script\.google\.com\/(a\/macros\/[^/]+\/|macros\/)s\/[^/]+\/exec$/.test(url)) {
      S.loginError = 'URL の形が違います。「https://script.google.com/macros/s/…/exec」の形です。'; render(); return;
    }
    if (!user) { S.loginError = 'ID を入れてください。'; render(); return; }
    if (key.length < 8) { S.loginError = 'Password は8文字以上です。'; render(); return; }
    if (url === CFG.DEFAULT_URL) store.del(LS.url); else store.set(LS.url, url);
    store.set(LS.user, user); store.set(LS.key, key); S.loginError = ''; S.status = 'loading'; load();
  });

  window.addEventListener('hashchange', function () { render(true); });

  /* アプリに戻ったとき、前回の読み込みから3分以上たっていれば、静かに読み直す(入力中の画面は作り直さない) */
  var loadingNow = false, loadingSince = 0;
  function resumeLoad() {
    // 読み込み中のまま40秒たったら、止まったものと見て、もう一度読む
    if (loadingNow && Date.now() - loadingSince < 40000) return;
    if (S.status === 'nokey' || !S.data || !endpointUrl() || !store.get(LS.key)) return;
    if (S.updatedAt && Date.now() - S.updatedAt.getTime() < 20000 && !S.fromCache) return;
    loadingNow = true; loadingSince = Date.now();
    TR.series = {}; TR.cur = null; ACC = {};
    load().then(function () { loadingNow = false; }, function () { loadingNow = false; });
  }
  /* 開いたままのホーム・温度の画面は、2分ごとに自動で読み直す(温度の記録は15分ごとに増える) */
  setInterval(function () {
    var r = route();
    if (document.visibilityState !== 'visible' || (r[0] && r[0] !== 'temp')) return;
    if (!S.updatedAt || Date.now() - S.updatedAt.getTime() < 110000) return;
    resumeLoad();
  }, 30000);
  document.addEventListener('visibilitychange', function () { if (document.visibilityState === 'visible') resumeLoad(); else scanStop(); });
  window.addEventListener('pageshow', function (e) { if (e.persisted) resumeLoad(); });

  /* ---------- 起動 ---------- */
  function boot() {
    // QR から開いたとき: ?id=ID を、その個体の画面に変える
    try {
      var qs = new URLSearchParams(location.search), qid = qs.get('id'), qu = qs.get('u');
      if (qid) {
        history.replaceState(null, '', location.pathname);
        // QR に ユーザーID(u)があって、ログイン中の ID と違う(または未ログイン)ときは、誰でも見られる概要を出す。自分のボトルなら、これまでどおり。
        var me = (store.get(LS.user) || '').trim().toLowerCase();
        location.hash = qrRoute(qu || '', qid);
      }
    } catch (e) { /* 無視 */ }

    loadCache();
    if (!endpointUrl() || !store.get(LS.key)) { S.status = 'nokey'; render(); }
    else { render(); load(); }

    if ('serviceWorker' in navigator && location.protocol === 'https:') {
      navigator.serviceWorker.register('sw.js').catch(function () { /* 無視 */ });
    }
  }
  boot();
})();
