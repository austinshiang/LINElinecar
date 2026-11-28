'use strict';
/* 車源助手 1.1.0 前端 —— LINE LIFF + Google Apps Script */
const C = window.APP_CONFIG, $ = id => document.getElementById(id);
const app = $('app'), nav = $('nav');
const FONT = '"Noto Sans TC","PingFang TC","Microsoft JhengHei",system-ui,sans-serif';

/* ---------- 小工具 ---------- */
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const txt = (v, f = '—') => v === '' || v == null ? f : esc(v);
const yes = v => v === true || String(v) === 'true';
const has = v => v !== '' && v != null;
const wan = n => (Number(n) / 10000).toLocaleString('zh-TW', {maximumFractionDigits: 4});
const money = n => has(n) ? wan(n) + ' 萬' : '未定價';
const miles = n => has(n) ? wan(n) + ' 萬 km' : '未填';
const vehicleName = v => [v.year, v.brand, v.model].filter(Boolean).join(' ') || '未命名草稿';
const dateVal = v => String(v || '').slice(0, 10);
const sleep = ms => new Promise(r => setTimeout(r, ms));
const ls = {
  get(k) { try { return JSON.parse(localStorage.getItem('ca:' + k)) } catch (e) { return null } },
  set(k, v) { try { localStorage.setItem('ca:' + k, JSON.stringify(v)) } catch (e) {} },
  clear() { try { Object.keys(localStorage).filter(k => k.startsWith('ca:')).forEach(k => localStorage.removeItem(k)) } catch (e) {} }
};
const ICON = {
  list: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M5 16l1.6-5.2A2 2 0 018.5 9.4h7a2 2 0 011.9 1.4L19 16"/><path d="M3.5 16h17v3h-17zM7 19v1.5M17 19v1.5"/><circle cx="7.5" cy="16" r=".6"/><circle cx="16.5" cy="16" r=".6"/></svg>',
  plus: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><circle cx="12" cy="12" r="9"/><path d="M12 8v8M8 12h8"/></svg>',
  store: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M4 9l1.5-4.5h13L20 9M4 9v10h16V9M4 9h16M10 19v-5h4v5"/></svg>',
  user: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><circle cx="12" cy="8.5" r="3.6"/><path d="M5 20c.8-3.6 3.6-5.2 7-5.2s6.2 1.6 7 5.2"/></svg>',
  cog: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="3"/><path d="M12 3v2.5M12 18.5V21M3 12h2.5M18.5 12H21M5.6 5.6l1.8 1.8M16.6 16.6l1.8 1.8M5.6 18.4l1.8-1.8M16.6 7.4l1.8-1.8"/></svg>',
  search: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="11" cy="11" r="6.5"/><path d="M16 16l4 4"/></svg>',
  filter: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"><path d="M4 7h16M7 12h10M10 17h4"/></svg>',
  grid: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"><rect x="4" y="4" width="7" height="7" rx="1.5"/><rect x="13" y="4" width="7" height="7" rx="1.5"/><rect x="4" y="13" width="7" height="7" rx="1.5"/><rect x="13" y="13" width="7" height="7" rx="1.5"/></svg>',
  rows: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"><rect x="4" y="5" width="16" height="6" rx="1.5"/><rect x="4" y="13" width="16" height="6" rx="1.5"/></svg>',
  check: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>',
  file: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"><path d="M6 3h8l4 4v14H6z"/><path d="M14 3v4h4"/></svg>'
};

/* ---------- 狀態 ---------- */
let me, workspace = '', all = [], screen = 0, busy = false;
let layout = ls.get('layout') || 'list', listScroll = 0;
const fs = {query: '', brand: '', owner: '', location: '', status: 'active', sort: 'updated', limit: 20};
const role = () => me?.memberships.find(x => x.id === workspace)?.role;
const canEdit = () => ['owner', 'admin'].includes(role());
const inClient = () => { try { return liff.isInClient() } catch (e) { return false } };

let toastTimer;
function msg(s = '', kind = '') {
  const t = $('toast'); clearTimeout(toastTimer);
  if (!s) { t.className = 'toast'; return }
  t.textContent = s; t.className = 'toast show ' + kind;
  if (kind !== 'sticky') toastTimer = setTimeout(() => t.className = 'toast', kind === 'err' ? 6500 : 3200);
}

/* ---------- 後端 API（讀取類自動重試一次） ---------- */
const READ = new Set(['whoami', 'list', 'detail', 'file', 'files', 'members', 'partnerList', 'platformList']);
async function api(action, params = {}) {
  const token = liff.getIDToken();
  if (!token) throw Error('LINE 登入失效，請重新開啟');
  const body = JSON.stringify({action, company: workspace, ...params, token});
  for (let attempt = 0; ; attempt++) {
    try {
      const r = await fetch(C.API_URL, {method: 'POST', headers: {'Content-Type': 'text/plain;charset=UTF-8'}, body, redirect: 'follow', credentials: 'omit'});
      if (!r.ok) throw Error('API HTTP ' + r.status);
      let j; try { j = await r.json() } catch (e) { throw Error('API 未回傳 JSON：檢查 GAS /exec 及公開部署設定') }
      if (!j.ok) { const err = Error(j.error || '操作失敗'); err.final = true; throw err }
      return j.data;
    } catch (e) {
      if (e.final || attempt >= 1 || !READ.has(action)) throw e;
      await sleep(700);
    }
  }
}

/* ---------- 二進位 / 圖片 ---------- */
function b64blob(o) { const a = atob(o.base64), b = new Uint8Array(a.length); for (let i = 0; i < a.length; i++) b[i] = a.charCodeAt(i); return new Blob([b], {type: o.mime}) }
function data64(blob) { return new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(String(r.result).split(',')[1]); r.onerror = rej; r.readAsDataURL(blob) }) }
function canvasBlob(c, q) { return new Promise((res, rej) => c.toBlob(b => b ? res(b) : rej(Error('圖片轉換失敗')), 'image/jpeg', q)) }
const tmp = new Set();
const tmpUrl = b => { const u = URL.createObjectURL(b); tmp.add(u); return u };
const clearTmp = () => { tmp.forEach(u => URL.revokeObjectURL(u)); tmp.clear() };

/* IndexedDB：縮圖／預覽圖跨次開啟快取（照片 ID 為 UUID，內容不會變） */
const idb = (() => {
  let p;
  const open = () => p || (p = new Promise((res, rej) => { const r = indexedDB.open('car-assistant', 1); r.onupgradeneeded = () => r.result.createObjectStore('img'); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error) }));
  const tx = (mode, fn) => open().then(db => new Promise((res, rej) => { const t = db.transaction('img', mode), q = fn(t.objectStore('img')); t.oncomplete = () => res(q && q.result); t.onerror = () => rej(t.error) }));
  return {get: k => tx('readonly', s => s.get(k)).catch(() => null), set: (k, v) => tx('readwrite', s => s.put(v, k)).catch(() => {}), clear: () => tx('readwrite', s => s.clear()).catch(() => {})};
})();
const mem = new Map(), inflight = new Map();
const remember = (key, blob) => { idb.set(key, blob); const u = URL.createObjectURL(blob); mem.set(key, u); return u };

/** 取得單張預覽（size: 'thumb' | 'preview'），含記憶體與 IndexedDB 快取 */
async function photoUrl(owner, id, photo, size = 'preview') {
  const key = size + '|' + photo;
  if (mem.has(key)) return mem.get(key);
  if (size === 'thumb' && mem.has('preview|' + photo)) return mem.get('preview|' + photo);
  if (inflight.has(key)) return inflight.get(key);
  const job = (async () => {
    const hit = await idb.get(key);
    if (hit) { const u = URL.createObjectURL(hit); mem.set(key, u); return u }
    const f = await api('file', {owner, id, data: {photo, thumb: size === 'thumb'}});
    return remember(key, b64blob(f));
  })();
  inflight.set(key, job);
  try { return await job } finally { inflight.delete(key) }
}

/* 列表封面：IntersectionObserver 懶載入 + 每 6 張合併成一次 API 呼叫 */
let noBatch = false, covQueue = [], covTimer, io;
function wantCover(el, v) {
  covQueue.push({el, v}); clearTimeout(covTimer); covTimer = setTimeout(flushCovers, 40);
}
function setCover(el, url) { if (el.isConnected) { el.src = url; el.classList.add('ready') } }
async function flushCovers() {
  const jobs = covQueue.splice(0), todo = [];
  await Promise.all(jobs.map(async ({el, v}) => {
    const key = 'thumb|' + v.cover, hit = mem.get(key) || mem.get('preview|' + v.cover);
    if (hit) return setCover(el, hit);
    const blob = await idb.get(key);
    if (blob) { const u = URL.createObjectURL(blob); mem.set(key, u); return setCover(el, u) }
    todo.push({el, v});
  }));
  if (!todo.length) return;
  const chunks = []; for (let i = 0; i < todo.length; i += 6) chunks.push(todo.slice(i, i + 6));
  let next = 0;
  await Promise.all([0, 1].map(async () => {
    while (next < chunks.length) {
      const part = chunks[next++].filter(j => j.el.isConnected);
      if (!part.length) continue;
      try {
        if (noBatch) throw Error('未知操作');
        const out = await api('files', {data: {items: part.map(j => ({owner: j.v.company, id: j.v.id, photo: j.v.cover}))}});
        part.forEach(j => { const f = out[j.v.cover]; if (f) setCover(j.el, remember('thumb|' + j.v.cover, b64blob(f))) });
      } catch (e) {
        if (/未知操作/.test(e.message)) noBatch = true;   // 後端尚未更新：退回逐張載入
        for (const j of part) { try { setCover(j.el, await photoUrl(j.v.company, j.v.id, j.v.cover, 'thumb')) } catch (e2) {} }
      }
    }
  }));
}

/* ---------- 儲存／下載（不跳轉） ----------
   LINE 內建瀏覽器：把原圖放進「頁內儲存面板」→ 系統分享（存到相簿）或長按圖片儲存，全程留在本頁。
   一般瀏覽器：直接觸發檔案下載。 */
function anchorDownload(blob, name) {
  const u = URL.createObjectURL(blob), a = document.createElement('a');
  a.href = u; a.download = name; a.rel = 'noopener'; a.style.display = 'none';
  document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(u), 60000);
}
function saveBlobs(items) {
  const isImg = i => /^image\//.test(i.blob.type), imgs = items.filter(isImg);
  if (!inClient() || !imgs.length) {
    items.forEach((i, k) => setTimeout(() => anchorDownload(i.blob, i.name), k * 400));
    return msg(items.length > 1 ? `已開始下載 ${items.length} 個檔案` : '已開始下載', 'ok');
  }
  items.filter(i => !isImg(i)).forEach(i => anchorDownload(i.blob, i.name));
  openSheet(imgs);
}
function openSheet(imgs) {
  const files = imgs.map(i => new File([i.blob], i.name, {type: i.blob.type || 'image/jpeg'})), canShare = !!navigator.canShare?.({files});
  const el = $('sheet'); el.hidden = false; document.body.classList.add('lock');
  el.innerHTML = `<div class="sheet-card"><h2>照片已備妥（${imgs.length} 張）</h2><div class="tip">${canShare ? '按「儲存到手機」選擇「儲存影像」；或' : ''}長按下方圖片，選「儲存影像／下載圖片」。不會離開此頁。</div><div class="sheet-body">${imgs.map(i => `<img src="${tmpUrl(i.blob)}" alt="${esc(i.name)}">`).join('')}</div><div class="row">${canShare ? '<button id="sheetShare" class="primary spacer">儲存到手機</button>' : ''}<button id="sheetClose" class="spacer">關閉</button></div></div>`;
  const close = () => { el.hidden = true; el.innerHTML = ''; document.body.classList.remove('lock') };
  $('sheetClose').onclick = close;
  el.onclick = e => { if (e.target === el) close() };
  if (canShare) $('sheetShare').onclick = () => navigator.share({files}).catch(e => { if (e.name !== 'AbortError') msg('此環境無法開啟系統分享，請改用長按圖片儲存', 'err') });
}

/** 輸出 ZIP：只在一般瀏覽器提供；JSZip 於需要時才載入 */
function loadJSZip() {
  if (window.JSZip) return Promise.resolve();
  return new Promise((res, rej) => { const s = document.createElement('script'); s.src = 'https://cdn.jsdelivr.net/npm/jszip@3.10.1/dist/jszip.min.js'; s.onload = res; s.onerror = () => rej(Error('ZIP 元件載入失敗')); document.head.append(s) });
}

/* ---------- 頁面框架 ---------- */
function page(html) { screen++; clearTmp(); msg(); $('actbar').hidden = true; document.body.classList.remove('hasbar'); app.innerHTML = html; window.scrollTo(0, 0); return screen }
const skeleton = (title, n = 4) => `<h1>${title}</h1><div class="list">${Array.from({length: n}, () => '<div class="car"><div class="pic"></div><div class="info"><div class="sub">載入中…</div></div></div>').join('')}</div>`;
function bind(id, fn) { const e = $(id); if (e) e.onclick = () => run(fn) }
function run(fn) { Promise.resolve().then(fn).catch(e => msg(e.message || String(e), 'err')) }
function guard(fn) { return async () => { if (busy) return; busy = true; try { await fn() } finally { busy = false } } }

const status = v => yes(v.published) ? v.status : '草稿';
function priceHtml(v, cls = '') {
  if (has(v.special)) return `<div class="price sale ${cls}"><span class="num">${wan(v.special)}</span><span class="unit">萬</span><s>${wan(v.price)} 萬</s></div>`;
  if (has(v.price)) return `<div class="price ${cls}"><span class="num">${wan(v.price)}</span><span class="unit">萬</span></div>`;
  return '<div class="price"><span class="none">未定價</span></div>';
}

/* ---------- 身分 / 選單 ---------- */
function applyIdentity() {
  const ws = $('workspace');
  ws.innerHTML = me.memberships.map(x => `<option value="${esc(x.id)}">${esc(x.name)}</option>`).join('');
  if (!me.memberships.some(x => x.id === workspace)) workspace = ls.get('ws:' + me.uid) && me.memberships.some(x => x.id === ls.get('ws:' + me.uid)) ? ls.get('ws:' + me.uid) : (me.memberships[0]?.id || '');
  ws.value = workspace; ws.hidden = !workspace;
  ws.onchange = () => { if (busy) { ws.value = workspace; return } workspace = ws.value; ls.set('ws:' + me.uid, workspace); menu(); run(inventory) };
  menu();
}
async function identity() { me = await api('whoami'); ls.set('me:' + me.uid, me); applyIdentity() }
function menu(active = '') {
  nav.hidden = false;
  const items = [
    workspace && ['nList', '車源', ICON.list, inventory],
    canEdit() && ['nNew', '新增', ICON.plus, () => form()],
    role() === 'owner' && ['nManage', '車行', ICON.store, management],
    ['nProfile', '帳號', ICON.user, profile],
    me.platform && ['nPlatform', '平台', ICON.cog, platform]
  ].filter(Boolean);
  nav.innerHTML = items.map(([id, t, ic]) => `<button id="${id}" class="${id === active ? 'on' : ''}">${ic}<span>${t}</span></button>`).join('');
  items.forEach(([id, , , f]) => bind(id, () => { if (!busy) return f() }));
}
const setNav = id => nav.querySelectorAll('button').forEach(b => b.classList.toggle('on', b.id === id));

/* ---------- 啟動 ---------- */
async function boot() {
  if (!/^https:\/\//.test(C.API_URL) || !/^\d+-/.test(C.LIFF_ID)) throw Error('請先修改 config.js 的 LIFF_ID 與 API_URL');
  fetch(C.API_URL, {mode: 'no-cors'}).catch(() => {});            // 預熱 GAS，縮短冷啟動
  await liff.init({liffId: C.LIFF_ID});
  if (!liff.isLoggedIn()) { liff.login(); return }
  const sub = liff.getDecodedIDToken()?.sub, cached = sub && ls.get('me:' + sub);
  if (cached) {                                                    // 先用上次身分秒開，背景再校對
    me = cached; applyIdentity();
    api('whoami').then(x => { if (JSON.stringify(x) !== JSON.stringify(me)) { me = x; ls.set('me:' + x.uid, x); applyIdentity() } }).catch(() => {});
  } else await identity();
  const q = new URLSearchParams(location.search), invite = q.get('invite');
  if (invite) return profile(invite);
  if (!workspace) return profile();
  const v = q.get('vehicle'), o = q.get('owner');
  if (v && o) {
    for (const m of [me.memberships.find(m => m.id === workspace), ...me.memberships.filter(m => m.id !== workspace)].filter(Boolean)) {
      workspace = m.id;
      try { await getDetail(o, v); $('workspace').value = workspace; menu(); return showDetail(o, v) } catch (e) {}
    }
    await inventory(); msg('此車輛未授權或已移除', 'err');
  } else await inventory();
}

/* ---------- 我的帳號 ---------- */
function profile(code = '') {
  page(`<h1>我的帳號</h1><div class="panel"><strong>${esc(me.name || 'LINE 使用者')}</strong><p class="small">LINE User ID（提供給平台管理員或自行設定初始管理員）</p><input id="myId" readonly value="${esc(me.uid)}"><button id="copyId" class="full">複製 ID</button></div><div class="panel"><h2>加入車行</h2><input id="inviteCode" placeholder="一次性員工邀請碼" value="${esc(code)}"><button class="primary full" id="join">接受邀請</button></div>${workspace ? '' : '<p class="muted">尚未取得車行授權，無法觀看車源。</p>'}<button id="logout" class="full">重新登入</button>`);
  setNav('nProfile');
  bind('copyId', async () => { try { await navigator.clipboard.writeText(me.uid); msg('已複製', 'ok') } catch (e) { $('myId').select(); msg('請長按複製 ID') } });
  bind('join', guard(async () => { await api('acceptInvite', {data: {code: $('inviteCode').value.trim()}}); history.replaceState(null, '', location.pathname); await identity(); await inventory() }));
  bind('logout', () => { liff.logout(); ls.clear(); idb.clear(); location.reload() });
}

/* ---------- 車源總表 ---------- */
let moreOpen = false;
async function inventory() {
  setNav('nList');
  const key = 'list:' + me.uid + ':' + workspace, cached = ls.get(key), y = listScroll; listScroll = 0;
  const n = page(cached ? '' : skeleton('車源總表'));
  if (cached) { all = cached; renderInventory(); window.scrollTo(0, y) }   // 先顯示上次資料，再背景更新
  let fresh;
  try { fresh = await api('list') } catch (e) { if (!cached) throw e; return msg('目前顯示的是上次的資料：' + e.message, 'err') }
  if (n !== screen) return;
  ls.set(key, fresh);
  if (!cached || JSON.stringify(fresh) !== JSON.stringify(cached)) { all = fresh; const sy = window.scrollY; renderInventory(); window.scrollTo(0, cached ? sy : y) }
}
function renderInventory() {
  const uniq = f => [...new Set(all.map(f).filter(Boolean))].sort();
  const opts = (vals, cur, label) => `<option value="">${label}</option>` + vals.map(([v, t]) => `<option value="${esc(v)}" ${v === cur ? 'selected' : ''}>${esc(t)}</option>`).join('');
  const st = [['active', '未售出'], ['在庫', '在庫'], ['已收訂', '已收訂'], ['即將到港', '即將到港'], ['已售出', '已售出'], ...(canEdit() ? [['draft', '草稿']] : [])];
  const sorts = [['updated', '最新更新'], ['purchase', '最新購入'], ['priceUp', '價格由低到高'], ['priceDown', '價格由高到低'], ['age', '在庫最久']];
  moreOpen = moreOpen || !!(fs.brand || fs.owner || fs.location);
  app.innerHTML = `<div class="stick"><div class="searchbar"><div class="search">${ICON.search}<input id="query" type="search" placeholder="搜尋車型、年份、配備" value="${esc(fs.query)}"></div><button id="filterBtn" class="iconbtn" aria-label="更多篩選">${ICON.filter}</button><button id="toggle" class="iconbtn" aria-label="切換顯示">${layout === 'list' ? ICON.grid : ICON.rows}</button></div><div class="chips">${st.map(([v, t]) => `<button class="chip ${fs.status === v ? 'on' : ''}" data-st="${v}">${t}</button>`).join('')}</div></div>
<div class="filters" id="moreFilters" ${moreOpen ? '' : 'hidden'}><select id="brandFilter">${opts(uniq(v => v.brand).map(x => [x, x]), fs.brand, '全部廠牌')}</select><select id="ownerFilter">${opts([...new Map(all.map(v => [v.company, v.companyName]))], fs.owner, '全部車行')}</select><select id="locationFilter">${opts(uniq(v => v.location).map(x => [x, x]), fs.location, '全部位子')}</select><select id="sort">${sorts.map(([v, t]) => `<option value="${v}" ${v === fs.sort ? 'selected' : ''}>${t}</option>`).join('')}</select></div>
<div class="meta"><span id="count"></span></div><div id="results" class="list"></div><button id="more" class="full" hidden>載入更多</button>`;
  $('query').oninput = e => { fs.query = e.target.value; fs.limit = 20; drawList() };
  [['brandFilter', 'brand'], ['ownerFilter', 'owner'], ['locationFilter', 'location'], ['sort', 'sort']].forEach(([id, k]) => $(id).onchange = e => { fs[k] = e.target.value; fs.limit = 20; drawList() });
  app.querySelectorAll('[data-st]').forEach(b => b.onclick = () => { fs.status = b.dataset.st; fs.limit = 20; app.querySelectorAll('[data-st]').forEach(x => x.classList.toggle('on', x === b)); drawList() });
  $('filterBtn').onclick = () => { moreOpen = !moreOpen; $('moreFilters').hidden = !moreOpen };
  $('toggle').onclick = () => { layout = layout === 'list' ? 'grid' : 'list'; ls.set('layout', layout); $('toggle').innerHTML = layout === 'list' ? ICON.grid : ICON.rows; drawList() };
  $('more').onclick = () => { fs.limit += 20; drawList() };
  drawList();
}
function drawList() {
  const term = fs.query.trim().toLowerCase();
  const list = all.filter(v => (!fs.brand || fs.brand === v.brand) && (!fs.owner || fs.owner === v.company) && (!fs.location || fs.location === v.location)
    && (!term || [vehicleName(v), v.equipment, v.notes, v.color, v.location].join(' ').toLowerCase().includes(term))
    && (fs.status === 'draft' ? !yes(v.published) : yes(v.published) && (fs.status === 'active' ? v.status !== '已售出' : v.status === fs.status)));
  const p = v => Number(v.special || v.price);
  list.sort((a, b) => fs.sort === 'priceUp' ? p(a) - p(b) : fs.sort === 'priceDown' ? p(b) - p(a) : fs.sort === 'age' ? String(a.purchase || '9999').localeCompare(String(b.purchase || '9999')) : fs.sort === 'purchase' ? String(b.purchase).localeCompare(String(a.purchase)) : String(b.updated).localeCompare(String(a.updated)));
  $('count').textContent = `共 ${list.length} 台`;
  const r = $('results'), shown = list.slice(0, fs.limit);
  r.className = 'list ' + (layout === 'grid' ? 'grid' : '');
  r.innerHTML = shown.map((v, i) => `<article class="car" data-i="${i}" tabindex="0"><img class="pic ${v.cover ? '' : 'ready'}" data-i="${i}" alt=""><div class="info"><span class="status ${esc(status(v))}">${esc(status(v))}</span><div class="title">${esc(vehicleName(v))}</div><div class="sub">${miles(v.mileage)} · ${txt(v.cc)} cc · ${txt(v.color)}</div><div class="sub">${esc(v.companyName)}${v.location ? ' · ' + esc(v.location) : ''}${v.company !== workspace ? ' · 合作' : ''}</div>${priceHtml(v)}</div></article>`).join('') || '<div class="empty">沒有符合條件的車源<br><span class="small">調整上方篩選條件試試看</span></div>';
  $('more').hidden = list.length <= fs.limit;
  io?.disconnect(); io = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) { io.unobserve(e.target); const v = shown[+e.target.dataset.i]; if (v?.cover) wantCover(e.target, v) } }), {rootMargin: '400px'});
  r.querySelectorAll('article').forEach((el, i) => {
    const v = shown[i]; io.observe(el.querySelector('img'));
    el.onclick = () => { listScroll = window.scrollY; run(() => showDetail(v.company, v.id)) };
    el.onkeydown = e => { if (e.key === 'Enter') el.click() };
  });
}

/* ---------- 車輛詳情 ---------- */
const detailCache = new Map();
const getDetail = (o, id) => api('detail', {owner: o, id});
async function showDetail(o, id) {
  setNav('nList');
  const key = workspace + '|' + o + '|' + id, cached = detailCache.get(key);
  const n = page(cached ? '' : '<div class="boot"><div class="spinner"></div><p>載入車輛…</p></div>');
  if (cached) renderDetail(o, id, cached);
  const d = await getDetail(o, id);
  if (n !== screen) return;
  detailCache.set(key, d);
  if (!cached || JSON.stringify(d) !== JSON.stringify(cached)) renderDetail(o, id, d);
}
function renderDetail(o, id, d) {
  const n = screen, v = d.vehicle, photos0 = d.photos.filter(p => p.kind === 'photo'), certs = d.photos.filter(p => p.kind === 'cert');
  const photos = [...photos0.filter(p => p.id === v.cover), ...photos0.filter(p => p.id !== v.cover)];   // 封面排第一
  const days = v.purchase ? Math.max(0, Math.floor((new Date(v.sold && v.status === '已售出' ? v.sold : Date.now()) - new Date(v.purchase)) / 86400000)) : '';
  app.innerHTML = `<div class="row"><button id="back">‹ 返回車源</button><span class="spacer"></span>${d.canEdit ? '<button id="edit">編輯</button>' : ''}</div>
${photos.length ? `<div class="herowrap" style="margin-top:10px"><div class="carousel" id="car">${photos.map((p, i) => `<div class="slide"><img id="h${i}" data-i="${i}" alt="照片 ${i + 1}"></div>`).join('')}</div><span class="counter" id="cnt">1 / ${photos.length}</span></div>` : ''}
<div class="vhead"><span class="status ${esc(status(v))}">${esc(status(v))}</span><h1>${esc(vehicleName(v))}</h1><div class="sub">${esc(v.companyName)}｜${txt(v.location)}</div></div>
${priceHtml(v, 'bigprice')}
<div class="specs">${[['年份', v.year], ['里程', miles(v.mileage)], ['排氣量', has(v.cc) ? v.cc + ' cc' : ''], ['顏色', v.color], ['在庫位子', v.location], ['在庫天數', days === '' ? '' : days + ' 天']].map(([k, x]) => `<div><span class="small">${k}</span><b>${txt(x)}</b></div>`).join('')}</div>
<p class="small">購入 ${txt(dateVal(v.purchase))}　成交 ${txt(dateVal(v.sold))}</p>
<div class="panel"><h2>重點配備</h2><p>${txt(v.equipment)}</p><h2>備註</h2><p style="white-space:pre-wrap">${txt(v.notes)}</p>${v.panorama ? `<p><a href="${esc(v.panorama)}" target="_blank" rel="noopener noreferrer">開啟 360° 全景</a></p>` : ''}</div>
${yes(v.published) && v.status !== '已售出' && photos.length ? '<button id="share" class="primary full">製作分享圖卡</button>' : ''}
<h2>照片（${photos.length}）</h2><div class="gallery" id="gallery">${photos.map((p, i) => `<div class="tile ${p.id === v.cover ? 'cover' : ''}"><img class="pic" data-i="${i}" id="g${i}" alt="照片 ${i + 1}">${d.canDownload ? `<button class="pick" data-sel="${i}" aria-pressed="false" aria-label="選取照片 ${i + 1}">${ICON.check}</button>` : ''}</div>`).join('') || '<p class="small">尚無照片</p>'}</div>
<h2>認證書</h2><div class="certlist">${certs.map((p, i) => `<button data-cert="${i}" ${d.canDownload ? '' : 'disabled'}>${ICON.file}<span>${esc(p.name)}</span></button>`).join('') || '<p class="small">無可見認證書</p>'}</div>${certs.length && inClient() ? '<p class="small">PDF 若無法在 LINE 內儲存，請按右上角「⋯」→ 以預設瀏覽器開啟。</p>' : ''}`;
  bind('back', inventory); bind('edit', () => form(v, d.photos)); bind('share', () => shareForm(d));

  /* 載入圖片：先放封面縮圖當佔位，再以 3 條連線載入預覽圖 */
  const urls = [], setImg = (i, u, low) => ['h', 'g'].forEach(k => { const el = $(k + i); if (el) { el.src = u; el.classList.toggle('low', !!low); el.classList.add('ready') } });
  if (photos.length) { const low = mem.get('thumb|' + photos[0].id); if (low) setImg(0, low, true) }
  let next = 0, failed = false;
  const worker = async () => {
    while (next < photos.length && screen === n) {
      const i = next++;
      try { const u = await photoUrl(o, id, photos[i].id, 'preview'); if (screen !== n) return; urls[i] = u; setImg(i, u, false) }
      catch (e) { if (!failed && screen === n) { failed = true; msg('部分照片讀取失敗，可重新開啟車輛', 'err') } }
    }
  };
  Promise.all([worker(), worker(), worker()]);
  const car = $('car');
  if (car) car.onscroll = () => { $('cnt').textContent = (Math.round(car.scrollLeft / car.clientWidth) + 1) + ' / ' + photos.length };

  /* 全螢幕看圖 */
  let cur = 0;
  const viewer = $('viewer');
  const closeViewer = () => { viewer.hidden = true; viewer.innerHTML = ''; document.body.classList.remove('lock') };
  function showV(i) {
    cur = (i + photos.length) % photos.length;
    if (!urls[cur]) return msg('照片載入中，請稍候');
    if (viewer.hidden) {
      viewer.hidden = false; document.body.classList.add('lock');
      viewer.innerHTML = `<div class="bar"><button id="vClose">關閉</button><span class="spacer" id="vCnt" style="text-align:center"></span>${d.canDownload ? '<button id="vSave">存原圖</button>' : '<span style="width:72px"></span>'}</div><div class="stage"><img id="vImg" alt=""></div><div class="foot"><button id="vPrev">‹ 上一張</button><button id="vNext">下一張 ›</button></div>`;
      $('vClose').onclick = closeViewer; $('vPrev').onclick = () => showV(cur - 1); $('vNext').onclick = () => showV(cur + 1);
      if (d.canDownload) $('vSave').onclick = () => run(guard(() => saveOriginals([photos[cur]])));
      let sx = 0; const st = viewer.querySelector('.stage');
      st.ontouchstart = e => sx = e.changedTouches[0].clientX;
      st.ontouchend = e => { const dx = e.changedTouches[0].clientX - sx; if (Math.abs(dx) > 45) showV(cur + (dx < 0 ? 1 : -1)) };
    }
    $('vImg').src = urls[cur]; $('vCnt').textContent = (cur + 1) + ' / ' + photos.length;
  }
  app.querySelectorAll('.slide img').forEach(el => el.onclick = () => showV(+el.dataset.i));

  /* 選取 / 下載（原圖） */
  const sel = new Set(), bar = $('actbar');
  const getFile = async p => b64blob(await api('file', {owner: o, id, data: {photo: p.id, original: true}}));
  async function saveOriginals(ps) {
    if (!ps.length) throw Error('請先選取照片');
    const lim = inClient() ? 12 : 40;
    if (ps.length > lim) throw Error(`一次最多 ${lim} 張，請分批選取`);
    const out = [];
    for (let i = 0; i < ps.length; i++) { msg(`取得原圖 ${i + 1}/${ps.length}`, 'sticky'); out.push({blob: await getFile(ps[i]), name: ps[i].name}) }
    msg(); saveBlobs(out);
  }
  async function zip(ps) {
    if (!ps.length) throw Error('請先選取照片');
    if (ps.reduce((a, p) => a + Number(p.bytes), 0) > 100 * 1024 * 1024) throw Error('一次 ZIP 上限 100 MB，請分批勾選');
    await loadJSZip(); const z = new JSZip();
    for (let i = 0; i < ps.length; i++) { msg(`取得原圖 ${i + 1}/${ps.length}`, 'sticky'); z.file(`${String(i + 1).padStart(3, '0')}_${ps[i].name}`, await getFile(ps[i])) }
    msg('打包中…', 'sticky'); anchorDownload(await z.generateAsync({type: 'blob', compression: 'STORE'}), vehicleName(v) + '.zip'); msg('ZIP 已開始下載', 'ok');
  }
  const picked = () => photos.filter((p, i) => sel.has(i));
  function drawBar() {
    bar.innerHTML = `<div class="grow"><b>${sel.size ? `已選 ${sel.size} 張` : '下載原圖'}</b><div class="small">${sel.size ? '' : '點照片右上角圓圈可多選'}</div></div>${sel.size ? '<button data-a="clear">清除</button><button data-a="sel" class="primary">儲存選取</button>' : '<button data-a="all" class="primary">儲存全部</button>'}${inClient() ? '' : '<button data-a="zip">ZIP</button>'}`;
  }
  if (d.canDownload && photos.length) {
    bar.hidden = false; document.body.classList.add('hasbar'); drawBar();
    bar.onclick = e => {
      const a = e.target.closest('button')?.dataset.a; if (!a) return;
      if (a === 'clear') { sel.clear(); app.querySelectorAll('.pick').forEach(b => b.setAttribute('aria-pressed', 'false')); return drawBar() }
      run(guard(() => a === 'zip' ? zip(sel.size ? picked() : photos) : saveOriginals(a === 'sel' ? picked() : photos)));
    };
  }
  $('gallery').onclick = e => {
    const pk = e.target.closest('.pick');
    if (pk) { const i = +pk.dataset.sel, on = !sel.has(i); on ? sel.add(i) : sel.delete(i); pk.setAttribute('aria-pressed', String(on)); return drawBar() }
    const im = e.target.closest('img'); if (im) showV(+im.dataset.i);
  };
  app.querySelectorAll('[data-cert]').forEach(e => e.onclick = () => run(guard(async () => { const p = certs[+e.dataset.cert]; msg('取得認證書…', 'sticky'); const blob = await getFile(p); msg(); saveBlobs([{blob, name: p.name}]) })));
}

/* ---------- 新增 / 編輯車源 ---------- */
const fieldDefs = [['brand', '廠牌', 'text'], ['model', '型號', 'text'], ['year', '年份', 'number'], ['cc', '排氣量（cc）', 'number'], ['color', '顏色', 'text'], ['mileage', '里程（萬 km）', 'number'], ['price', '開價（萬元）', 'number'], ['special', '特惠價（萬元）', 'number'], ['location', '在庫位子', 'text'], ['purchase', '購入日期', 'date'], ['sold', '成交日期', 'date'], ['panorama', '360 全景網址', 'url']];
/** 解碼一次，同時產生 1280px 預覽圖與 480px 列表縮圖 */
async function makeImages(file) {
  const url = URL.createObjectURL(file);
  try {
    const im = new Image(); im.src = url; await im.decode();
    const draw = max => { const r = Math.min(1, max / Math.max(im.naturalWidth, im.naturalHeight)), c = document.createElement('canvas'); c.width = Math.max(1, Math.round(im.naturalWidth * r)); c.height = Math.max(1, Math.round(im.naturalHeight * r)); const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.drawImage(im, 0, 0, c.width, c.height); return c };
    const pc = draw(1280); let preview = await canvasBlob(pc, .8);
    if (preview.size > 1024 * 1024) preview = await canvasBlob(pc, .55);
    if (preview.size > 1024 * 1024) throw Error('預覽圖過大');
    return {preview, thumb: await canvasBlob(draw(480), .7)};
  } finally { URL.revokeObjectURL(url) }
}
function form(v = {}, existing = []) {
  if (!canEdit()) throw Error('無建檔權限');
  let current = v, files = [];
  const draftId = v.id || 'V-' + crypto.randomUUID();
  page(`<h1>${v.id ? '編輯車源' : '新增車源'}</h1><div class="panel two">${fieldDefs.map(([k, t, type]) => {
    let val = v[k] ?? '';
    if (['price', 'special', 'mileage'].includes(k) && val !== '') val = Number(val) / 10000;
    if (type === 'date') val = dateVal(val);
    return `<label>${t}<input id="f_${k}" type="${type}" ${type === 'number' ? 'step="any" min="0" inputmode="decimal"' : ''} value="${esc(val)}"></label>`;
  }).join('')}<label>販售狀態<select id="f_status">${['在庫', '已收訂', '即將到港', '已售出'].map(s => `<option ${s === (v.status || '在庫') ? 'selected' : ''}>${s}</option>`).join('')}</select></label></div>
<div class="panel"><label>重點配備<textarea id="f_equipment" rows="3">${esc(v.equipment || '')}</textarea></label><label>備註<textarea id="f_notes" rows="3">${esc(v.notes || '')}</textarea></label><label class="check"><input type="checkbox" id="f_shared" ${v.id && !yes(v.shared) ? '' : 'checked'}>共享給合作車行</label><label class="check"><input type="checkbox" id="f_certShared" ${yes(v.certShared) ? 'checked' : ''}>合作車行可查看認證書</label></div>
<div class="panel"><h2>照片及認證書</h2><label>原始車照（單檔最多 12 MB）<input type="file" id="photos" multiple accept="image/*"></label><label style="margin-top:10px">認證書（圖片或 PDF）<input type="file" id="cert" multiple accept="image/*,application/pdf"></label><p class="small">已保存 ${existing.length} 個檔案；第一張照片預設封面。HEIC 若手機無法解碼，請先轉成 JPG。</p><div id="existing"></div><div id="queue"></div><progress id="progress" value="0" max="1"></progress></div>
<button id="draft" class="full">保存草稿／上傳照片</button><button id="publish" class="primary full">${yes(v.published) ? '儲存修改' : '正式發布'}</button><button id="cancel" class="full">返回</button>`);
  setNav(v.id ? 'nList' : 'nNew');
  function readFields() {
    const x = {};
    fieldDefs.forEach(([k]) => { let val = $('f_' + k).value; if (['price', 'special', 'mileage'].includes(k) && val !== '') val = Math.round(Number(val) * 10000); x[k] = val });
    ['status', 'equipment', 'notes'].forEach(k => x[k] = $('f_' + k).value);
    ['shared', 'certShared'].forEach(k => x[k] = $('f_' + k).checked);
    return x;
  }
  function redraw() {
    $('queue').innerHTML = files.map((p, i) => `<div class="row"><span class="small spacer">${esc(p.file.name)} · ${esc(p.state)}</span>${p.state !== '已保存' ? `<button data-remove="${i}">移除</button>` : ''}</div>`).join('');
    $('queue').querySelectorAll('[data-remove]').forEach(e => e.onclick = () => { if (busy) return; files.splice(Number(e.dataset.remove), 1); redraw() });
    $('existing').innerHTML = existing.filter(p => p.kind === 'photo').map(p => `<label class="check"><input type="radio" name="cover" value="${esc(p.id)}" ${p.id === current.cover ? 'checked' : ''}>${esc(p.name)}${p.id === current.cover ? '（封面）' : ''}</label>`).join('');
  }
  function add(e, kind) { if (busy) return; for (const file of e.target.files) files.push({file, kind, id: crypto.randomUUID(), state: '待上傳'}); e.target.value = ''; redraw() }
  $('photos').onchange = e => add(e, 'photo'); $('cert').onchange = e => add(e, 'cert'); redraw();
  async function save(publish) {
    const x = readFields(), pending = files.filter(f => f.state !== '已保存');
    if (publish && (!x.brand || !x.model || !x.year || x.mileage === '' || x.price === '' || (!current.cover && !pending.some(p => p.kind === 'photo')))) throw Error('正式發布需廠牌、型號、年份、里程、開價及封面');
    ['draft', 'publish', 'cancel'].forEach(k => $(k).disabled = true);
    try {
      const selected = app.querySelector('input[name=cover]:checked')?.value;
      current = await api('save', {id: current.id || '', data: {...x, draftId, version: current.version, publish: false}});
      let i = 0, bad = 0; const progress = $('progress'); progress.max = Math.max(pending.length, 1); progress.value = 0;
      for (const f of pending) {
        try {
          if (f.file.size > 12 * 1024 * 1024) throw Error('超過 12 MB');
          f.state = '處理中'; redraw();
          const mime = f.file.type || (/\.hei[cf]$/i.test(f.file.name) ? 'image/heic' : '');
          const imgs = f.kind === 'photo' ? await makeImages(f.file) : null;
          const p = await api('upload', {id: current.id, data: {photoId: f.id, kind: f.kind, name: f.file.name, mime, original: await data64(f.file), preview: imgs ? await data64(imgs.preview) : '', thumb: imgs ? await data64(imgs.thumb) : ''}});
          f.state = '已保存'; if (!existing.some(z => z.id === p.id)) existing.push(p);
        } catch (e) { f.state = '失敗：' + e.message; bad++ }
        progress.value = ++i; redraw();
      }
      if (selected && selected !== current.cover) await api('cover', {id: current.id, data: {photo: selected}});
      const d = await getDetail(workspace, current.id); current = d.vehicle; existing = d.photos; redraw();
      detailCache.clear();
      if (bad) { msg(`已保存成功檔案；${bad} 個失敗，請修正或重試。未執行新車正式發布。`, 'err'); return }
      if (publish) { current = await api('save', {id: current.id, data: {...x, version: current.version, publish: true}}); await showDetail(workspace, current.id); msg('已發布', 'ok') }
      else msg('已保存。可稍後從草稿繼續建檔。', 'ok');
    } finally { ['draft', 'publish', 'cancel'].forEach(k => { if ($(k)) $(k).disabled = false }) }
  }
  bind('draft', guard(() => save(false))); bind('publish', guard(() => save(true))); bind('cancel', () => { if (!busy) return inventory() });
}

/* ---------- 平台管理 / 車行管理 ---------- */
const loading = t => `<h1>${t}</h1><div class="boot"><div class="spinner"></div></div>`;
async function platform() {
  setNav('nPlatform');
  const n = page(loading('平台管理中心')), cs = await api('platformList'); if (n !== screen) return;
  app.innerHTML = `<h1>平台管理中心</h1><div class="panel"><h2>建立車行</h2><label>名稱<input id="companyName"></label><label style="margin-top:10px">負責人 LINE User ID<input id="ownerId" value="${esc(me.uid)}"></label><button id="create" class="primary full">建立獨立試算表與資料夾</button></div>${cs.map((c, i) => `<div class="panel row"><div class="spacer"><strong>${esc(c.name)}</strong><div class="small">${yes(c.enabled) ? '啟用中' : '已停用'}</div></div><button data-company="${i}">${yes(c.enabled) ? '停用' : '啟用'}</button></div>`).join('')}`;
  bind('create', guard(async () => { await api('createCompany', {data: {name: $('companyName').value, owner: $('ownerId').value}}); await identity(); await platform(); msg('已建立車行', 'ok') }));
  app.querySelectorAll('[data-company]').forEach(e => e.onclick = () => run(guard(async () => { const c = cs[Number(e.dataset.company)]; if (!confirm(`確定${yes(c.enabled) ? '停用' : '啟用'} ${c.name}？`)) return; await api('setCompany', {company: c.id, data: {enabled: !yes(c.enabled)}}); await identity(); await platform() })));
}
async function management() {
  setNav('nManage');
  const n = page(loading('車行管理')), [ms, ps] = await Promise.all([api('members'), api('partnerList')]); if (n !== screen) return;
  app.innerHTML = `<h1>車行管理</h1><div class="panel"><h2>員工邀請</h2><select id="inviteRole"><option value="viewer">一般業務（唯讀）</option><option value="admin">管理員</option></select><button id="invite" class="primary full">建立 24 小時一次性邀請碼</button><pre id="inviteOut" hidden></pre></div><h2>員工權限</h2>${ms.map((m, i) => `<div class="panel"><div class="small">${esc(m.uid)}</div>${m.role === 'owner' ? '<strong>負責人</strong>' : `<select id="role${i}" style="margin-top:6px"><option value="viewer" ${m.role === 'viewer' ? 'selected' : ''}>一般業務</option><option value="admin" ${m.role === 'admin' ? 'selected' : ''}>管理員</option></select><label class="check"><input id="enabled${i}" type="checkbox" ${yes(m.enabled) ? 'checked' : ''}>啟用</label><button data-member="${i}" class="full">儲存</button>`}</div>`).join('')}<h2>合作車行</h2>${ps.companies.map((c, i) => { const r = ps.relations.find(r => r.a === c.id || r.b === c.id), op = !r || r.status === 'ended' ? 'request' : r.status === 'active' ? 'end' : r.requester === workspace ? 'end' : 'accept'; return `<div class="panel row"><div class="spacer"><strong>${esc(c.name)}</strong><div class="small">${esc({active: '合作中', pending: '待確認', ended: '已解除'}[r?.status] || '未合作')}</div></div><button data-partner="${i}" data-op="${op}">${{request: '提出合作', end: r?.status === 'active' ? '解除合作' : '取消邀請', accept: '接受合作'}[op]}</button></div>` }).join('') || '<p class="muted">尚無其他車行。</p>'}`;
  bind('invite', guard(async () => { const x = await api('invite', {data: {role: $('inviteRole').value}}); const o = $('inviteOut'); o.hidden = false; o.textContent = x.code + '\nhttps://liff.line.me/' + C.LIFF_ID + '?invite=' + encodeURIComponent(x.code) }));
  app.querySelectorAll('[data-member]').forEach(e => e.onclick = () => run(guard(async () => { const i = Number(e.dataset.member); await api('setMember', {data: {uid: ms[i].uid, role: $('role' + i).value, enabled: $('enabled' + i).checked}}); msg('權限已更新', 'ok') })));
  app.querySelectorAll('[data-partner]').forEach(e => e.onclick = () => run(guard(async () => { const c = ps.companies[Number(e.dataset.partner)]; if (!confirm('確認合作操作：' + c.name)) return; await api('partner', {data: {other: c.id, op: e.dataset.op}}); await management() })));
}

/* ---------- 分享圖卡 ---------- */
function rr(x, X, Y, W, H, r) { x.beginPath(); x.moveTo(X + r, Y); x.arcTo(X + W, Y, X + W, Y + H, r); x.arcTo(X + W, Y + H, X, Y + H, r); x.arcTo(X, Y + H, X, Y, r); x.arcTo(X, Y, X + W, Y, r); x.closePath() }
function wrap(x, text, maxW, maxLines) {
  const tk = String(text || '').match(/[\u3400-\u9fff]|[^\s\u3400-\u9fff]+|\s+/g) || [], lines = []; let line = '';
  for (const t of tk) { if (x.measureText(line + t).width > maxW && line.trim()) { lines.push(line.trim()); line = t.trim() ? t : '' } else line += t }
  if (line.trim()) lines.push(line.trim());
  if (lines.length > maxLines) { lines.length = maxLines; let l = lines[maxLines - 1]; while (l && x.measureText(l + '…').width > maxW) l = l.slice(0, -1); lines[maxLines - 1] = l + '…' }
  return lines;
}
function tag(x, text, X, Y, bg, fg, px = 28, padX = 22, H = 52) {
  x.font = `700 ${px}px ${FONT}`; const W = x.measureText(text).width + padX * 2;
  rr(x, X, Y, W, H, H / 2); x.fillStyle = bg; x.fill(); x.fillStyle = fg; x.textBaseline = 'middle'; x.fillText(text, X + padX, Y + H / 2 + 1); x.textBaseline = 'alphabetic'; return W;
}
function drawCard(cv, im, v, o) {
  const w = 1080, h = Math.round(w / o.ratio), x = cv.getContext('2d'), pad = 60, barH = 108;
  cv.width = w; cv.height = h;
  const ph = Math.round(h * (o.ratio >= .7 ? .5 : .44)), top = ph - 52, bottom = h - barH, tall = o.ratio < .7;
  x.fillStyle = '#f1f4f1'; x.fillRect(0, 0, w, h);
  /* 照片（填滿裁切 / 完整顯示） */
  x.save(); x.beginPath(); x.rect(0, 0, w, ph); x.clip();
  if (o.full) { x.fillStyle = '#0c1a13'; x.fillRect(0, 0, w, ph) }
  const s = (o.full ? Math.min : Math.max)(w / im.width, ph / im.height), dw = im.width * s, dh = im.height * s;
  x.drawImage(im, (w - dw) / 2, o.full ? (ph - dh) / 2 : Math.min(0, (ph - dh) * .45), dw, dh);
  const g = x.createLinearGradient(0, 0, 0, 170); g.addColorStop(0, 'rgba(0,0,0,.42)'); g.addColorStop(1, 'rgba(0,0,0,0)'); x.fillStyle = g; x.fillRect(0, 0, w, 170);
  x.restore();
  tag(x, v.companyName || '', 36, 36, 'rgba(11,61,42,.9)', '#fff');
  const showSp = o.special && has(v.special);
  if (showSp) { x.font = `800 30px ${FONT}`; const tw = x.measureText('特惠').width + 56; tag(x, '特惠', w - 36 - tw, 36, '#d4342c', '#fff', 30, 28, 56) }
  tag(x, yes(v.published) ? v.status : '草稿', pad, top - 76, '#0b7a4e', '#fff');
  /* 資訊面板 */
  x.save(); x.shadowColor = 'rgba(0,0,0,.2)'; x.shadowBlur = 36; x.shadowOffsetY = -6; x.fillStyle = '#fff';
  x.beginPath(); x.moveTo(0, bottom); x.lineTo(0, top + 50); x.arcTo(0, top, 50, top, 50); x.lineTo(w - 50, top); x.arcTo(w, top, w, top + 50, 50); x.lineTo(w, bottom); x.closePath(); x.fill(); x.restore();
  const tPx = tall ? 74 : 64; x.font = `800 ${tPx}px ${FONT}`; x.fillStyle = '#14221b';
  let y = top + 40 + tPx; wrap(x, vehicleName(v), w - pad * 2, 2).forEach(l => { x.fillText(l, pad, y); y += tPx * 1.18 }); y -= tPx * .5;
  let cx = pad; [has(v.mileage) ? miles(v.mileage) : '', has(v.cc) ? v.cc + ' cc' : '', v.color || '', v.location || ''].filter(Boolean).forEach(t => { x.font = `700 28px ${FONT}`; if (cx + x.measureText(t).width + 44 > w - pad) return; cx += tag(x, t, cx, y, '#e6f2eb', '#0b5a39') + 12 });
  y += 52 + 30;
  const roomEnd = bottom - 230;
  if (has(v.equipment) && o.ratio < .9) { x.font = `400 31px ${FONT}`; x.fillStyle = '#52645b'; wrap(x, v.equipment, w - pad * 2, tall ? 5 : 2).forEach(l => { if (y + 44 <= roomEnd) { x.fillText(l, pad, y + 30); y += 46 } }) }
  /* 價格 */
  const by = bottom - 50;
  if (has(v.price) || has(v.special)) {
    const val = showSp ? v.special : (has(v.price) ? v.price : v.special), col = showSp ? '#d4342c' : '#0b5a39';
    x.font = `700 30px ${FONT}`; x.fillStyle = showSp ? '#d4342c' : '#687870'; x.fillText(showSp ? '特惠價' : '開價', pad, by - 108);
    if (showSp) { const lw = x.measureText('特惠價').width; x.font = `500 30px ${FONT}`; x.fillStyle = '#8a988f'; const t = '原價 ' + wan(v.price) + ' 萬', tx = pad + lw + 22; x.fillText(t, tx, by - 108); x.fillRect(tx, by - 118, x.measureText(t).width, 2) }
    let px = 124; do { x.font = `800 ${px}px ${FONT}`; px -= 4 } while (x.measureText(wan(val)).width > w - pad * 2 - 90 && px > 60);
    x.fillStyle = col; x.fillText(wan(val), pad, by); const nw = x.measureText(wan(val)).width; x.font = `800 52px ${FONT}`; x.fillText('萬', pad + nw + 10, by);
  } else { x.font = `800 80px ${FONT}`; x.fillStyle = '#0b5a39'; x.fillText('價格電議', pad, by) }
  /* 底部聯絡列 */
  x.fillStyle = '#0b3d2a'; x.fillRect(0, bottom, w, barH); x.fillStyle = '#3fd08d'; x.fillRect(0, bottom, w, 6);
  x.textBaseline = 'middle'; x.fillStyle = '#fff'; x.font = `700 36px ${FONT}`;
  const left = o.contact || '歡迎預約賞車'; x.fillText(wrap(x, left, w * .6, 1)[0] || '', pad, bottom + barH / 2 + 3);
  x.textAlign = 'right'; x.font = `500 27px ${FONT}`; x.fillStyle = 'rgba(255,255,255,.72)'; x.fillText(wrap(x, v.companyName || '', w * .32, 1)[0] || '', w - pad, bottom + barH / 2 + 3); x.textAlign = 'left'; x.textBaseline = 'alphabetic';
}
async function shareForm(d) {
  const v = d.vehicle, n = page(loading('分享圖卡'));
  const url = await photoUrl(v.company, v.id, v.cover, 'preview'); if (screen !== n) return;
  const im = new Image(); im.src = url; await im.decode(); await (document.fonts?.ready); if (screen !== n) return;
  const o = {ratio: 1, contact: ls.get('contact') || '', special: has(v.special), full: false};
  app.innerHTML = `<div class="row"><button id="back">‹ 返回車輛</button></div><h1>分享圖卡</h1><canvas id="marketing"></canvas>
<div class="panel"><label>圖卡比例<div class="seg" id="ratioSeg"><button data-r="1" class="on">1:1</button><button data-r=".8">4:5</button><button data-r=".5625">9:16</button></div></label><label style="margin-top:10px">業務聯絡方式（選填）<input id="contact" maxlength="60" placeholder="姓名／電話／LINE" value="${esc(o.contact)}"></label>${has(v.special) ? '<label class="check"><input type="checkbox" id="showSpecial" checked>顯示特惠價</label>' : ''}<label class="check"><input type="checkbox" id="fitFull">完整顯示照片（不裁切）</label></div>
<button id="saveCard" class="primary full">儲存圖卡到手機</button><button id="lineShare" class="full" ${C.PUBLIC_IMAGE_BASE ? '' : 'disabled'}>LINE 分享圖卡／群組 Flex 卡片</button>
<p class="small">對外分享圖卡會公開封面、車型、開價及所選資訊。LINE 分享需 Worker 圖片代理，公開副本有效 7 天；已傳送或下載的圖卡無法撤回。</p>`;
  const cv = $('marketing'), draw = () => drawCard(cv, im, v, o);
  app.querySelectorAll('#ratioSeg button').forEach(b => b.onclick = () => { o.ratio = Number(b.dataset.r); app.querySelectorAll('#ratioSeg button').forEach(x => x.classList.toggle('on', x === b)); draw() });
  $('contact').oninput = e => { o.contact = e.target.value; ls.set('contact', o.contact); draw() };
  $('fitFull').onchange = e => { o.full = e.target.checked; draw() };
  if ($('showSpecial')) $('showSpecial').onchange = e => { o.special = e.target.checked; draw() };
  draw();
  bind('back', () => showDetail(v.company, v.id));
  bind('saveCard', async () => saveBlobs([{blob: await canvasBlob(cv, .92), name: vehicleName(v) + '.jpg'}]));
  bind('lineShare', guard(async () => {
    if (!liff.isApiAvailable('shareTargetPicker')) throw Error('此環境未支援 LINE 分享，請改下載圖卡');
    if (!confirm('確定公開這張行銷圖卡？群組或客戶可能轉傳。')) return;
    const blob = await canvasBlob(cv, .72); if (blob.size > 1024 * 1024) throw Error('圖卡大於 1 MB，請改用下載');
    const x = await api('shareImage', {owner: v.company, id: v.id, data: {image: await data64(blob)}}), img = C.PUBLIC_IMAGE_BASE.replace(/\/$/, '') + '/image/' + x.token;
    const link = 'https://liff.line.me/' + C.LIFF_ID + '?vehicle=' + encodeURIComponent(v.id) + '&owner=' + encodeURIComponent(v.company);
    const messages = [{type: 'image', originalContentUrl: img, previewImageUrl: img}, {type: 'flex', altText: vehicleName(v) + ' ' + money(v.price), contents: {type: 'bubble', hero: {type: 'image', url: img, size: 'full', aspectRatio: String(o.ratio === 1 ? '1:1' : o.ratio === .8 ? '4:5' : '9:16'), aspectMode: 'fit'}, body: {type: 'box', layout: 'vertical', contents: [{type: 'text', text: vehicleName(v).slice(0, 180), weight: 'bold', wrap: true}, {type: 'text', text: '開價 ' + money(v.price), size: 'xl', weight: 'bold'}, {type: 'text', text: '完整車源限授權員工', size: 'xs', color: '#777777', wrap: true}]}, footer: {type: 'box', layout: 'vertical', contents: [{type: 'button', style: 'primary', action: {type: 'uri', label: '查看內部車源', uri: link}}]}}}];
    const result = await liff.shareTargetPicker(messages, {isMultiple: true});
    msg(result?.status === 'success' ? 'LINE 已回報分享成功' : '已關閉分享選單或未回報完成');
  }));
}

boot().catch(e => { page('<h1>無法啟動</h1><p>請檢查 LIFF 與後端設定。</p><button id="retry" class="primary full">重試</button>'); msg(e.message || String(e), 'err'); bind('retry', () => location.reload()) });
