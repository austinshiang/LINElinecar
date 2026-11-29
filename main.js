'use strict';
/* 啟動、登入、路由、底部導覽。官方帳號圖文選單／深層連結：?page=list|search|new|manage|me|platform */
const ROUTES = {
  list: () => viewInventory(), search: () => viewInventory({ focus: true }),
  car: (o, id) => viewDetail(o, id), new: () => viewNew(), edit: id => viewEdit(id), share: (o, id) => viewShare(o, id),
  manage: () => viewManage(), me: () => viewMe(), platform: () => viewPlatform(), join: code => viewJoin(code), partner: code => viewPartnerJoin(code)
};
const NAV_OF = { list: 'list', car: 'list', edit: 'list', share: 'list', search: 'search', new: 'new', manage: 'manage', me: 'me', platform: 'platform', join: 'me', partner: 'me' };

function go(path, replace) {
  const h = '#/' + path;
  if (location.hash === h) return route();
  if (replace) location.replace(h); else location.hash = h;
}
function back() { if (S.depth > 0 && history.length > 1) history.back(); else go('list', true); }

function buildNav(active) {
  const items = [
    S.ws && ['list', '車源', ICON.list], S.ws && ['search', '搜尋', ICON.search], canEdit() && ['new', '新增', ICON.plus],
    canEdit() && ['manage', '車行', ICON.store], ['me', '我的', ICON.user], S.me?.platform && ['platform', '平台', ICON.cog]
  ].filter(Boolean);
  nav.hidden = false; nav.dataset.n = items.length;
  nav.innerHTML = items.map(([k, t, ic]) => `<button data-nav="${k}" class="${k === active ? 'on' : ''}">${ic}<span>${t}</span></button>`).join('');
  nav.querySelectorAll('[data-nav]').forEach(b => b.onclick = () => { S.scrollY = 0; go(b.dataset.nav); });
}
function applyIdentity(prefer) {
  const ms = S.me.memberships, ws = $('workspace'), saved = ls.get('ws');
  S.ws = [prefer, S.ws, saved].find(x => x && ms.some(m => m.id === x)) || (ms[0]?.id || '');
  ls.set('ws', S.ws);
  ws.innerHTML = ms.map(x => `<option value="${esc(x.id)}">${esc(x.name)}</option>`).join(''); ws.value = S.ws; ws.hidden = ms.length < 2;
  ws.onchange = () => { if (S.busy) { ws.value = S.ws; return; } S.ws = ws.value; ls.set('ws', S.ws); S.all = ls.get('list:' + S.me.uid + ':' + S.ws) || []; S.allAt = 0; detailCache.clear(); buildNav('list'); go('list'); };
  buildNav(NAV_OF[currentName()] || 'list');
}
const currentName = () => (location.hash.replace(/^#\/?/, '').split('/')[0] || 'list');

function route() {
  if (!S.me) return;
  const parts = location.hash.replace(/^#\/?/, '').split('/').map(decodeURIComponent), name = parts.shift() || 'list';
  buildNav(NAV_OF[name] || 'list');
  if (!S.ws && !['me', 'join', 'platform', 'partner'].includes(name)) {
    begin('<h1>歡迎使用車源助手</h1><div class="panel"><p>你還沒有加入任何車行。</p><p class="small">請向車行負責人索取邀請連結，用 LINE 點開就會自動加入。</p></div><button id="toMe" class="primary full">前往我的帳號</button>');
    return bind('toMe', () => go('me'));
  }
  run(() => (ROUTES[name] || ROUTES.list)(...parts));
}
window.addEventListener('hashchange', () => { S.depth++; route(); });

function readParams() {
  const q = new URLSearchParams(location.search), st = q.get('liff.state');
  if (st) { const i = st.indexOf('?'); new URLSearchParams(i >= 0 ? st.slice(i + 1) : '').forEach((v, k) => { if (!q.has(k)) q.set(k, v); }); }
  return q;
}
function paramsToHash(q) {
  if (q.get('invite')) return '#/join/' + encodeURIComponent(q.get('invite'));
  if (q.get('partner')) return '#/partner/' + encodeURIComponent(q.get('partner'));
  if (q.get('vehicle') && q.get('owner')) return `#/car/${encodeURIComponent(q.get('owner'))}/${encodeURIComponent(q.get('vehicle'))}`;
  const p = q.get('page'); return p && ROUTES[p] && !['car', 'edit', 'share', 'join', 'partner'].includes(p) ? '#/' + p : '';
}

async function boot() {
  if (!/^\d+-/.test(C.LIFF_ID || '')) throw Error('請先在 config.js 設定 LIFF_ID');
  if (!/^https:\/\/.+\/exec/.test(C.API_URL || '')) throw Error('請先在 config.js 填入 Apps Script 的 /exec 網址');
  S.strict = !!ls.get('strict');
  const params = readParams(), deep = paramsToHash(params), cached = ls.get('me');
  /* 先用上次的資料秒開畫面，LINE 登入與後端在背景進行 */
  let shell = false;
  if (cached && !deep && (!location.hash || location.hash === '#/list' || location.hash === '#/')) {
    S.me = cached; applyIdentity(ls.get('ws')); const list = ls.get('list:' + cached.uid + ':' + S.ws);
    if (S.ws && list && list.length) { S.all = list; S.allAt = Date.now(); shell = true; begin(); renderInventory(); }
  }
  fetch(C.API_URL, { mode: 'no-cors' }).catch(() => { });          // 預熱後端，縮短冷啟動
  await liff.init({ liffId: C.LIFF_ID });
  if (!liff.isLoggedIn()) { liff.login({ redirectUri: location.href }); return; }
  liffReadyResolve();
  const sub = liff.getDecodedIDToken()?.sub;
  if (cached && sub && cached.uid !== sub) { ls.clear(); S.me = null; S.all = []; shell = false; }
  const r = await api('init', { company: (S.me && S.ws) || ls.get('ws') || '' });
  S.me = r.me; ls.set('me', r.me); applyIdentity(r.ws);
  const list = r.vehicles || []; ls.set('list:' + r.me.uid + ':' + S.ws, list);
  const changed = JSON.stringify(list) !== JSON.stringify(S.all); S.all = list; S.allAt = Date.now();
  if (deep) { history.replaceState(null, '', location.pathname + deep); route(); return; }
  if (params.has('page') || params.has('liff.state')) history.replaceState(null, '', location.pathname + location.hash);
  if (shell && currentName() === 'list') { if (changed && $('results')) { const y = window.scrollY; renderInventory(); window.scrollTo(0, y); } buildNav('list'); return; }
  route();
}
boot().catch(e => { nav.hidden = true; begin('<h1>無法啟動</h1><div class="panel"><p>請檢查 LIFF 與後端設定。</p></div><button id="retry" class="primary full">重試</button>'); msg(e.message || String(e), 'err'); bind('retry', () => location.reload()); });
