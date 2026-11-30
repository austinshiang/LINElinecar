'use strict';
/* 車源助手 2.0 — 核心：工具、狀態、API、圖片網址直連、下載（含進度條） */
const C = window.APP_CONFIG || {};
const $ = id => document.getElementById(id);
const SLOTS = C.SLOTS || ['封面', '車頭', '車尾', '儀表板', '內裝', '左側', '右側', '引擎室', '其他'];
const STATUSES = ['在庫', '已收訂', '即將到港', '已售出'];
const ROLE_NAME = { owner: '負責人', admin: '負責人', viewer: '一般業務' }; // 「管理員」只指平台管理員（後台），車行內一律稱負責人
const FONT = '"Noto Sans TC","PingFang TC","Microsoft JhengHei",system-ui,sans-serif';
const app = $('app'), nav = $('nav');

/* ───────── 狀態 ───────── */
const S = { me: null, ws: '', all: [], allAt: 0, screen: 0, busy: false, layout: 'list', depth: 0, strict: false };

/* ───────── 小工具 ───────── */
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const has = v => v !== '' && v != null;
const yes = v => v === true || String(v) === 'true';
const txt = (v, f = '—') => has(v) ? esc(v) : f;
const fmt = n => Number(n).toLocaleString('zh-TW', { maximumFractionDigits: 2 });
const money = n => has(n) ? fmt(n) + ' 萬' : '未定價';
const miles = n => has(n) ? fmt(n) + ' 萬 km' : '未填';
const vehicleName = v => [v.year, v.brand, v.model].filter(Boolean).join(' ') || '未命名車輛';
const sleep = ms => new Promise(r => setTimeout(r, ms));
const todayStr = () => new Date().toLocaleDateString('sv-SE', { timeZone: 'Asia/Taipei' });
const APP_VERSION = '2.5.0';
const OA_URL = /^@[\w.-]{3,}$/.test(C.OA_ID || '') ? 'https://line.me/R/ti/p/%40' + C.OA_ID.slice(1) : '';
/* 在庫天數提醒：2 個月內正常、4 個月起注意、6 個月起警示 */
const ageLevel = d => d === '' ? '' : d >= 180 ? 'red' : d >= 120 ? 'amber' : d <= 60 ? 'ok' : 'mid';
const ageLabel = d => ({ red: '警示', amber: '注意', ok: '', mid: '' }[ageLevel(d)] || '');
const ageHtml = d => d === '' ? '' : `<span class="age ${ageLevel(d)}">${d} 天${ageLabel(d) ? '・' + ageLabel(d) : ''}</span>`;
const daysIn = v => v.purchase ? Math.max(0, Math.floor((new Date((v.status === '已售出' && v.sold) ? v.sold : todayStr()) - new Date(v.purchase)) / 864e5)) : '';
const slotRank = p => { const i = SLOTS.indexOf(p.slot); return i < 0 ? 99 : i; };
const ls = {
  get(k) { try { return JSON.parse(localStorage.getItem('ca:' + k)); } catch (e) { return null; } },
  set(k, v) { try { localStorage.setItem('ca:' + k, JSON.stringify(v)); } catch (e) { } },
  clear() { try { Object.keys(localStorage).filter(k => k.startsWith('ca:')).forEach(k => localStorage.removeItem(k)); } catch (e) { } }
};
const myRole = () => S.me?.memberships.find(x => x.id === S.ws)?.role;
const canEdit = () => ['owner', 'admin'].includes(myRole());
const isOwner = () => myRole() === 'owner';
const inClient = () => { try { return liff.isInClient(); } catch (e) { return false; } };
const svg = d => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${d}</svg>`;
const ICON = {
  list: svg('<path d="M5 16l1.6-5.2A2 2 0 018.5 9.4h7a2 2 0 011.9 1.4L19 16"/><path d="M3.5 16h17v3h-17zM7 19v1.5M17 19v1.5"/>'),
  search: svg('<circle cx="11" cy="11" r="6.5"/><path d="M16 16l4 4"/>'),
  plus: svg('<circle cx="12" cy="12" r="9"/><path d="M12 8v8M8 12h8"/>'),
  store: svg('<path d="M4 9l1.5-4.5h13L20 9M4 9v10h16V9M4 9h16M10 19v-5h4v5"/>'),
  user: svg('<circle cx="12" cy="8.5" r="3.6"/><path d="M5 20c.8-3.6 3.6-5.2 7-5.2s6.2 1.6 7 5.2"/>'),
  cog: svg('<circle cx="12" cy="12" r="3"/><path d="M12 3v2.5M12 18.5V21M3 12h2.5M18.5 12H21M5.6 5.6l1.8 1.8M16.6 16.6l1.8 1.8M5.6 18.4l1.8-1.8M16.6 7.4l1.8-1.8"/>'),
  filter: svg('<path d="M4 7h16M7 12h10M10 17h4"/>'),
  grid: svg('<rect x="4" y="4" width="7" height="7" rx="1.5"/><rect x="13" y="4" width="7" height="7" rx="1.5"/><rect x="4" y="13" width="7" height="7" rx="1.5"/><rect x="13" y="13" width="7" height="7" rx="1.5"/>'),
  rows: svg('<rect x="4" y="5" width="16" height="6" rx="1.5"/><rect x="4" y="13" width="16" height="6" rx="1.5"/>'),
  check: svg('<path d="M5 12.5l4.5 4.5L19 7.5"/>').replace('stroke-width="1.8"', 'stroke-width="3"'),
  file: svg('<path d="M6 3h8l4 4v14H6z"/><path d="M14 3v4h4"/>'),
  download: svg('<path d="M12 4v11M7.5 11l4.5 4.5 4.5-4.5M5 19h14"/>'),
  car: svg('<path d="M5 16l1.6-5.2A2 2 0 018.5 9.4h7a2 2 0 011.9 1.4L19 16"/><path d="M3.5 16h17v3h-17z"/>')
};

let toastTimer, toastAt = 0;
function msg(s = '', kind = '') {
  const t = $('toast'); clearTimeout(toastTimer); toastAt = s ? Date.now() : 0;
  if (!s) { t.className = 'toast'; return; }
  t.textContent = s; t.className = 'toast show ' + kind;
  if (kind !== 'sticky') toastTimer = setTimeout(() => t.className = 'toast', kind === 'err' ? 6500 : 3000);
}

/* ───────── 畫面框架 ───────── */
function begin(html = '') {
  S.screen++; closeOverlays(); if (Date.now() - toastAt > 1200) msg(); $('actbar').hidden = true;
  document.body.classList.remove('hasbar');
  app.innerHTML = html; return S.screen;
}
const stale = n => n !== S.screen;
const loadingHtml = t => `<h1>${t}</h1><div class="boot"><div class="spinner"></div></div>`;
const skeleton = (title, n = 4) => `${title ? `<h1>${title}</h1>` : ''}<div class="list">${Array.from({ length: n }, () => '<div class="car"><div class="pic"></div><div class="info"><div class="sub">載入中…</div></div></div>').join('')}</div>`;
/* 頂端進度條：任何按鍵動作或後端請求進行中都會顯示，最短顯示 0.5 秒避免一閃而過 */
const Top = (() => {
  let n = 0, since = 0, timer = 0, el = null;
  const node = () => el || (el = Object.assign(document.createElement('div'), { id: 'topbar', innerHTML: '<i></i>' }), document.body.appendChild(el), el);
  return {
    on() { if (n++ === 0) { clearTimeout(timer); since = Date.now(); node().classList.add('on'); } },
    off() { if (--n > 0) return; n = 0; const wait = Math.max(0, 500 - (Date.now() - since)); timer = setTimeout(() => node().classList.remove('on'), wait); }
  };
})();
function run(fn) { Top.on(); return Promise.resolve().then(fn).catch(e => { if (e && e.name === 'AbortError') return; msg(e.message || String(e), 'err'); }).finally(() => Top.off()); }
function guard(fn) { return async () => { if (S.busy) return; S.busy = true; try { await fn(); } finally { S.busy = false; } }; }
function bind(id, fn) { const e = $(id); if (e) e.onclick = () => run(fn); }
function closeOverlays() {
  const v = $('viewer'); v.hidden = true; v.innerHTML = '';
  const s = $('sheet'); s.hidden = true; s.innerHTML = '';
  document.body.classList.remove('lock');
}
function openPanel(html) {
  const el = $('sheet'); el.hidden = false; document.body.classList.add('lock');
  el.innerHTML = `<div class="sheet-card">${html}</div>`;
  const close = () => { el.hidden = true; el.innerHTML = ''; document.body.classList.remove('lock'); };
  el.onclick = e => { if (e.target === el) close(); };
  return close;
}

/* ───────── 呼叫後端 ───────── */
let liffReadyResolve; const liffReady = new Promise(r => liffReadyResolve = r);
const READ = new Set(['init', 'whoami', 'list', 'detail', 'file', 'members', 'inviteList', 'inviteInfo', 'partnerInfo', 'partnerList', 'platformList']);
async function fetchPost(body) {
  const r = await fetch(C.API_URL, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=UTF-8' }, body, redirect: 'follow', credentials: 'omit' });
  if (!r.ok) throw Error('API HTTP ' + r.status);
  try { return await r.json(); } catch (e) { throw Error('後端沒有回傳 JSON：請確認 Apps Script 部署為「任何人」可存取'); }
}
function xhrPost(body, onProgress) {
  return new Promise((resolve, reject) => {
    const x = new XMLHttpRequest(); x.open('POST', C.API_URL); x.setRequestHeader('Content-Type', 'text/plain;charset=UTF-8');
    x.upload.onprogress = e => { if (e.lengthComputable) onProgress(e.loaded / e.total); };
    x.onload = () => { try { resolve(JSON.parse(x.responseText)); } catch (e) { reject(Error('後端沒有回傳 JSON')); } };
    x.onerror = () => reject(Error('網路中斷，請檢查連線後重試')); x.ontimeout = () => reject(Error('上傳逾時')); x.timeout = 180000;
    x.send(body);
  });
}
function relogin() {
  const k = 'ca:relogin', last = Number(sessionStorage.getItem(k) || 0);
  if (Date.now() - last < 30000) return; sessionStorage.setItem(k, String(Date.now()));
  try { liff.logout(); } catch (e) { }
  liff.login({ redirectUri: location.href });
}
async function api(action, params = {}, opt = {}) {
  Top.on(); try { return await apiInner(action, params, opt); } finally { Top.off(); }
}
async function apiInner(action, params, opt) {
  await liffReady;
  const token = liff.getIDToken(); if (!token) { relogin(); throw Error('LINE 登入已過期，正在重新登入…'); }
  const body = JSON.stringify({ action, company: S.ws, ...params, token });
  for (let attempt = 0; ; attempt++) {
    try {
      if (opt.progress) opt.progress(.1);
      const j = await fetchPost(body); // 不用 XHR 上傳進度：掛上 upload 監聽會觸發 CORS 預檢，Apps Script 不支援預檢，會變成「網路中斷」
      if (!j.ok) { const e = Error(j.error || '操作失敗'); e.final = true; e.code = j.code; throw e; }
      return j.data;
    } catch (e) {
      if (e.code === 'AUTH') { relogin(); throw e; }
      if (e.final || attempt >= 1 || !READ.has(action)) throw e;
      await sleep(600);
    }
  }
}

/* ───────── 二進位 / 圖片 ───────── */
function b64blob(o) { const a = atob(o.base64), b = new Uint8Array(a.length); for (let i = 0; i < a.length; i++) b[i] = a.charCodeAt(i); return new Blob([b], { type: o.mime }); }
function data64(blob) { return new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(String(r.result).split(',')[1]); r.onerror = () => rej(Error('讀取檔案失敗')); r.readAsDataURL(blob); }); }
function canvasBlob(c, q) { return new Promise((res, rej) => c.toBlob(b => b ? res(b) : rej(Error('圖片轉換失敗')), 'image/jpeg', q)); }
const tmpUrls = new Set();
const tmpUrl = b => { const u = URL.createObjectURL(b); tmpUrls.add(u); return u; };
/** Google 圖片 CDN：照片資料夾為「知道連結可檢視」，瀏覽器直接向 Google 取圖，不經過後端 */
const gimg = (fid, spec) => `https://lh3.googleusercontent.com/d/${fid}=${spec}`;
const gasImgCache = new Map();
async function gasImage(owner, vid, pid) {
  if (gasImgCache.has(pid)) return gasImgCache.get(pid);
  const f = await api('file', { owner, id: vid, data: { photo: pid } });
  const u = URL.createObjectURL(b64blob(f)); gasImgCache.set(pid, u); return u;
}
/** 設定圖片：先走 CDN，失敗才退回後端讀取 */
function setImg(img, fid, spec, fallback) {
  img.referrerPolicy = 'no-referrer'; img.decoding = 'async';
  img.onload = () => img.classList.add('ready');
  img.onerror = () => {
    img.onerror = null;
    if (fallback) fallback().then(u => { img.src = u; }).catch(() => img.classList.add('ready', 'broken'));
    else img.classList.add('ready', 'broken');
  };
  img.src = gimg(fid, spec);
}
function loadScript(src) {
  return new Promise((res, rej) => { const s = document.createElement('script'); s.src = src; s.onload = res; s.onerror = () => rej(Error('元件載入失敗：' + src)); document.head.append(s); });
}

/* ───────── 下載（不跳轉、含進度條） ───────── */
const Prog = {
  ac: null,
  show(title) {
    const el = $('dl'); this.ac = new AbortController(); el.hidden = false;
    el.innerHTML = `<div class="dl-card"><div class="dl-top"><b>${esc(title)}</b><button id="dlCancel">取消</button></div><div class="bar"><i id="dlBar"></i></div><div class="small" id="dlText">準備中…</div></div>`;
    $('dlCancel').onclick = () => this.ac.abort(); return this.ac;
  },
  set(text, frac) { const b = $('dlBar'); if (!b) return; b.style.width = Math.max(2, Math.min(100, frac * 100)) + '%'; $('dlText').textContent = text; },
  hide() { const el = $('dl'); el.hidden = true; el.innerHTML = ''; this.ac = null; }
};
function fixName(name, mime) {
  const ext = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp', 'image/gif': 'gif' }[mime]; if (!ext) return name;
  const base = String(name).replace(/\.[^.\/]+$/, ''), cur = (String(name).match(/\.([^.]+)$/) || [])[1]?.toLowerCase();
  return cur && (cur === ext || (cur === 'jpeg' && ext === 'jpg')) ? name : base + '.' + ext;
}
/** 取得一張原圖：優先走 Google CDN（快、有進度），失敗才經後端 */
async function fetchOriginal(it, onBytes, signal) {
  if (!S.strict && it.fid) {
    try {
      const r = await fetch(gimg(it.fid, 's0'), { signal, mode: 'cors', referrerPolicy: 'no-referrer' });
      const type = r.headers.get('content-type') || '';
      if (!r.ok || !/^image\//.test(type)) throw Error('cdn');
      const total = Number(r.headers.get('content-length')) || it.bytes || 0;
      if (!r.body) { const b = await r.blob(); onBytes(1, 1); return b; }
      const rd = r.body.getReader(), chunks = []; let got = 0;
      for (; ;) { const { done, value } = await rd.read(); if (done) break; chunks.push(value); got += value.length; onBytes(got, total || got * 2); }
      return new Blob(chunks, { type });
    } catch (e) { if (e.name === 'AbortError') throw e; }
  }
  onBytes(0, 1);
  const f = await api('file', { owner: it.owner, id: it.vid, data: { photo: it.id, original: true } });
  if (signal?.aborted) throw new DOMException('cancel', 'AbortError');
  onBytes(1, 1); return b64blob(f);
}
function anchorDownload(blob, name) {
  const u = URL.createObjectURL(blob), a = document.createElement('a');
  a.href = u; a.download = name; a.rel = 'noopener'; a.style.display = 'none';
  document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(u), 60000);
}
async function collectBlobs(items, title, each) {
  const ac = Prog.show(title), out = [];
  try {
    for (let i = 0; i < items.length; i++) {
      const it = items[i], label = `第 ${i + 1} / ${items.length} 張　${it.name}`;
      Prog.set(label, i / items.length);
      const blob = await fetchOriginal(it, (g, t) => Prog.set(label + `　${Math.min(99, Math.round(g / (t || 1) * 100))}%`, (i + Math.min(.98, g / (t || 1))) / items.length), ac.signal);
      const r = { blob, name: fixName(it.name, blob.type) };
      if (each) await each(r, i); else out.push(r);
    }
    Prog.set('完成', 1);
  } finally { await sleep(250); Prog.hide(); }
  return out;
}
/** 原圖下載。一般瀏覽器：逐張直接下載；LINE 內建瀏覽器：頁內面板長按儲存／系統分享 */
async function downloadPhotos(items) {
  if (!items.length) throw Error('請先選取照片');
  const line = inClient(), max = line ? 12 : 60;
  if (items.length > max) throw Error(`一次最多 ${max} 張，請分批選取${line ? '，或用「分享相簿連結」取得全部' : ''}`);
  if (!line) {
    await collectBlobs(items, '下載原圖', async r => { anchorDownload(r.blob, r.name); await sleep(300); });
    return msg(items.length > 1 ? `已下載 ${items.length} 張` : '已下載', 'ok');
  }
  openSheet(await collectBlobs(items, '取得原圖'));
}
async function zipPhotos(items, zipName) {
  if (!items.length) throw Error('請先選取照片');
  if (items.length > 80) throw Error('一次最多打包 80 張');
  await loadScript('https://cdn.jsdelivr.net/npm/jszip@3.10.1/dist/jszip.min.js');
  const z = new JSZip(), used = new Set();
  await collectBlobs(items, '取得原圖', r => { let n = r.name; for (let k = 2; used.has(n); k++) n = r.name.replace(/(\.[^.]+)?$/, '_' + k + '$1'); used.add(n); z.file(n, r.blob); });
  Prog.show('打包 ZIP');
  try { const out = await z.generateAsync({ type: 'blob', compression: 'STORE' }, m => Prog.set(`打包中 ${Math.round(m.percent)}%`, m.percent / 100)); anchorDownload(out, zipName + '.zip'); } finally { await sleep(200); Prog.hide(); }
  msg('ZIP 已開始下載', 'ok');
}
/** 存檔交付：一般瀏覽器直接下載；LINE 內置瀏覽器開啟儲存面板 */
function saveBlobs(list) {
  if (!inClient()) { list.forEach((r, i) => setTimeout(() => anchorDownload(r.blob, r.name), i * 400)); return msg('已開始下載', 'ok'); }
  const imgs = list.filter(r => /^image\//.test(r.blob.type)), rest = list.filter(r => !/^image\//.test(r.blob.type));
  rest.forEach(r => anchorDownload(r.blob, r.name));
  if (rest.length) msg('PDF 若沒有開始下載，請按右上角「⋯」→ 以預設瀏覽器開啟', 'sticky');
  if (imgs.length) openSheet(imgs);
}
/** LINE 內：長按圖片儲存，或呼叫手機原生分享（存到相簿、傳給客戶） */
function openSheet(list) {
  const close = openPanel(`<h2>照片已備妥（${list.length} 張）</h2><div class="tip">長按下方圖片，選「儲存影像」即可存到相簿，不會離開此頁。</div><div class="sheet-body" id="sheetBody"></div><div class="row"><button id="sheetShare" class="primary spacer" hidden>儲存／分享到手機</button><button id="sheetClose" class="spacer">關閉</button></div>`);
  const body = $('sheetBody');
  list.forEach(r => { const im = new Image(); im.alt = r.name; im.src = tmpUrl(r.blob); body.append(im); });
  $('sheetClose').onclick = close;
  const files = list.map(r => new File([r.blob], r.name, { type: r.blob.type || 'image/jpeg' }));
  let can = false; try { can = !!navigator.canShare?.({ files }); } catch (e) { }
  if (!can) return;
  const b = $('sheetShare'); b.hidden = false;
  b.onclick = () => navigator.share({ files }).catch(e => { if (!['AbortError', 'NotAllowedError'].includes(e.name)) msg('此環境無法開啟系統分享，請改用長按圖片儲存', 'err'); });
}
