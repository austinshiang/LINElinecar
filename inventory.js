'use strict';
/* 車源總表：計數器、搜尋、篩選、排序、清單／圖卡、分批顯示 */
const fs = { query: '', brand: '', owner: '', location: '', status: 'active', sort: 'ageNew', pmin: '', pmax: '', period: '', limit: 20, more: false };
S.layout = ls.get('layout') || 'list';
S.scrollY = 0;
let moreObs = null;
const PERIODS = { monthSold: '本月銷售', monthBought: '本月買入', yearSold: '今年銷售' };
const SORTS = [['ageNew', '在庫天數 短→長'], ['ageOld', '在庫天數 長→短'], ['updated', '最新更新'], ['purchase', '最新購入'], ['priceUp', '價格 低→高'], ['priceDown', '價格 高→低']];

function counters() {
  const ym = todayStr().slice(0, 7), y = todayStr().slice(0, 4), own = S.all.filter(v => v.company === S.ws);
  return {
    stock: own.filter(v => v.status === '在庫' || v.status === '已收訂').length,
    monthSold: own.filter(v => v.status === '已售出' && String(v.sold).startsWith(ym)).length,
    monthBought: own.filter(v => String(v.purchase).startsWith(ym)).length,
    yearSold: own.filter(v => v.status === '已售出' && String(v.sold).startsWith(y)).length
  };
}
/* 聯合在庫：自己＋已合作車行（對方共享的車源）目前在庫的總台數 */
function unionHtml() {
  const stockish = S.all.filter(v => v.status === '在庫' || v.status === '已收訂'), by = new Map();
  stockish.forEach(v => by.set(v.company, { name: v.companyName, n: (by.get(v.company)?.n || 0) + 1 }));
  if (by.size < 2) return '';
  return `<div class="union" id="union"><span class="small">聯合車行在庫</span><b class="big">${stockish.length}</b><span class="small">台</span>${[...by].map(([id, o]) => `<button class="uchip" data-uown="${esc(id)}">${esc(o.name)} ${o.n}</button>`).join('')}</div>`;
}
function filtered() {
  const term = fs.query.trim().toLowerCase(), ym = todayStr().slice(0, 7), y = todayStr().slice(0, 4);
  const pmin = fs.pmin === '' ? null : Number(fs.pmin), pmax = fs.pmax === '' ? null : Number(fs.pmax);
  const p = v => Number(has(v.special) ? v.special : v.price);
  const list = S.all.filter(v => {
    if (fs.brand && fs.brand !== v.brand) return false;
    if (fs.owner && fs.owner !== v.company) return false;
    if (fs.location && fs.location !== v.location) return false;
    if (term && ![vehicleName(v), v.equipment, v.color, v.location, v.id].join(' ').toLowerCase().includes(term)) return false;
    if (pmin != null && !(p(v) >= pmin)) return false;
    if (pmax != null && !(p(v) <= pmax)) return false;
    if (fs.period) {
      if (v.company !== S.ws) return false;
      if (fs.period === 'monthSold') return v.status === '已售出' && String(v.sold).startsWith(ym);
      if (fs.period === 'yearSold') return v.status === '已售出' && String(v.sold).startsWith(y);
      return String(v.purchase).startsWith(ym);
    }
    return (fs.status === 'active' ? v.status !== '已售出' : v.status === fs.status);
  });
  const age = v => v.purchase ? daysIn(v) : -1;
  list.sort((a, b) => {
    switch (fs.sort) {
      case 'priceUp': return (p(a) || 1e9) - (p(b) || 1e9);
      case 'priceDown': return (p(b) || -1) - (p(a) || -1);
      case 'ageOld': return age(b) - age(a);
      case 'ageNew': return (age(a) < 0 ? 1e9 : age(a)) - (age(b) < 0 ? 1e9 : age(b));
      case 'purchase': return String(b.purchase).localeCompare(String(a.purchase));
      default: return String(b.updated).localeCompare(String(a.updated));
    }
  });
  return list;
}

async function viewInventory(opt = {}) {
  const n = begin(S.all.length ? '' : skeleton('車源總表'));
  if (S.all.length) { renderInventory(opt); window.scrollTo(0, S.scrollY || 0); S.scrollY = 0; }
  if (S.all.length && Date.now() - S.allAt < 45000 && !opt.force) return;
  try {
    const fresh = await api('list');
    if (stale(n)) { S.all = fresh; S.allAt = Date.now(); ls.set('list:' + S.me.uid + ':' + S.ws, fresh); return; }
    const changed = JSON.stringify(fresh) !== JSON.stringify(S.all);
    S.all = fresh; S.allAt = Date.now(); ls.set('list:' + S.me.uid + ':' + S.ws, fresh);
    if (changed || !$('results')) { const y = window.scrollY; renderInventory(opt); window.scrollTo(0, y); }
  } catch (e) { if (!S.all.length) throw e; msg('目前顯示的是上次的資料：' + e.message, 'err'); }
}

function renderInventory(opt = {}) {
  const uniq = f => [...new Set(S.all.map(f).filter(Boolean))].sort((a, b) => String(a).localeCompare(String(b), 'zh-TW'));
  const opts = (pairs, cur, label) => `<option value="">${label}</option>` + pairs.map(([v, t]) => `<option value="${esc(v)}" ${v === cur ? 'selected' : ''}>${esc(t)}</option>`).join('');
  const st = [['active', '未售出'], ['在庫', '在庫'], ['已收訂', '已收訂'], ['即將到港', '即將到港'], ['已售出', '已售出']];
  const c = counters(), cn = S.me.memberships.find(x => x.id === S.ws)?.name || '';
  const hasPartners = new Set(S.all.map(v => v.company)).size > 1;
  fs.more = fs.more || !!(fs.brand || fs.owner || fs.location || fs.pmin || fs.pmax) || !!opt.focus;
  app.innerHTML = `<div class="stats" aria-label="${esc(cn)}統計">${[['stock', '目前在庫', ''], ['monthSold', '本月銷售', 'monthSold'], ['monthBought', '本月買入', 'monthBought'], ['yearSold', '今年銷售', 'yearSold']].map(([k, t, p]) => `<button class="stat ${fs.period && fs.period === p ? 'on' : ''}" data-stat="${k}"><b>${c[k]}</b><span>${t}</span></button>`).join('')}</div>
${unionHtml()}
<div class="stick"><div class="searchbar"><div class="search">${ICON.search}<input id="query" type="search" enterkeyhint="search" placeholder="搜尋車型、年份、配備" value="${esc(fs.query)}"></div><button id="filterBtn" class="iconbtn ${fs.more ? 'on' : ''}" aria-label="更多篩選">${ICON.filter}</button><button id="printBtn" class="iconbtn" aria-label="列印模式">${ICON.print}</button><button id="toggle" class="iconbtn" aria-label="切換顯示">${S.layout === 'list' ? ICON.grid : ICON.rows}</button></div>
<div class="chips">${fs.period ? `<button class="chip on" id="clearPeriod">${PERIODS[fs.period]} ✕</button>` : ''}${st.map(([v, t]) => `<button class="chip ${!fs.period && fs.status === v ? 'on' : ''}" data-st="${v}">${t}</button>`).join('')}</div></div>
<div class="filters" id="moreFilters" ${fs.more ? '' : 'hidden'}>
<select id="brandFilter">${opts(uniq(v => v.brand).map(x => [x, x]), fs.brand, '全部廠牌')}</select>
${hasPartners ? `<select id="ownerFilter">${opts([...new Map(S.all.map(v => [v.company, v.companyName]))], fs.owner, '全部車行')}</select>` : ''}
<select id="locationFilter">${opts(uniq(v => v.location).map(x => [x, x]), fs.location, '全部位子')}</select>
<select id="sort">${SORTS.map(([v, t]) => `<option value="${v}" ${v === fs.sort ? 'selected' : ''}>${t}</option>`).join('')}</select>
<label class="rng">價格（萬）<span><input id="pmin" type="number" inputmode="decimal" min="0" placeholder="最低" value="${esc(fs.pmin)}"><i>～</i><input id="pmax" type="number" inputmode="decimal" min="0" placeholder="最高" value="${esc(fs.pmax)}"></span></label>
<button id="resetF" class="full">清除全部篩選</button></div>
<div class="meta"><span id="count"></span></div><div id="results" class="list"></div><div id="sentinel"></div><button id="more" class="full" hidden>載入更多</button>`;
  const redo = () => { fs.limit = 20; drawList(); };
  $('query').oninput = e => { fs.query = e.target.value; redo(); };
  [['brandFilter', 'brand'], ['ownerFilter', 'owner'], ['locationFilter', 'location'], ['sort', 'sort']].forEach(([id, k]) => { const el = $(id); if (el) el.onchange = e => { fs[k] = e.target.value; redo(); }; });
  $('pmin').oninput = e => { fs.pmin = e.target.value; redo(); }; $('pmax').oninput = e => { fs.pmax = e.target.value; redo(); };
  app.querySelectorAll('[data-st]').forEach(b => b.onclick = () => { fs.status = b.dataset.st; fs.period = ''; renderInventory(); });
  app.querySelectorAll('[data-stat]').forEach(b => b.onclick = () => {
    const k = b.dataset.stat; fs.owner = ''; fs.query = '';
    if (k === 'stock') { fs.period = ''; fs.status = 'active'; fs.owner = S.ws; } else fs.period = fs.period === k ? '' : k;
    renderInventory(); window.scrollTo(0, 0);
  });
  if ($('clearPeriod')) $('clearPeriod').onclick = () => { fs.period = ''; renderInventory(); };
  $('filterBtn').onclick = () => { fs.more = !fs.more; $('moreFilters').hidden = !fs.more; $('filterBtn').classList.toggle('on', fs.more); };
  $('resetF').onclick = () => { Object.assign(fs, { query: '', brand: '', owner: '', location: '', status: 'active', sort: 'ageNew', pmin: '', pmax: '', period: '', limit: 20 }); renderInventory(); };
  $('printBtn').onclick = () => openPrint();
  app.querySelectorAll('[data-uown]').forEach(b => b.onclick = () => { fs.owner = b.dataset.uown; fs.status = 'active'; fs.period = ''; fs.more = true; renderInventory(); });
  if ($('union')) $('union').onclick = e => { if (e.target.closest('[data-uown]')) return; fs.owner = ''; fs.status = 'active'; fs.period = ''; renderInventory(); };
  $('toggle').onclick = () => { S.layout = S.layout === 'list' ? 'grid' : 'list'; ls.set('layout', S.layout); $('toggle').innerHTML = S.layout === 'list' ? ICON.grid : ICON.rows; drawList(); };
  $('more').onclick = () => { fs.limit += 20; drawList(); };
  moreObs?.disconnect(); moreObs = new IntersectionObserver(es => { const m = $('more'); if (!m) return moreObs.disconnect(); if (es[0].isIntersecting && !m.hidden) { fs.limit += 20; drawList(); } }, { rootMargin: '600px' }); moreObs.observe($('sentinel'));
  drawList();
  if (opt.focus) setTimeout(() => $('query')?.focus(), 80);
}

function cardHtml(v, i) {
  const stText = v.status, d = daysIn(v);
  return `<article class="car" data-i="${i}" tabindex="0"><div class="pic-wrap"><img class="pic ${v.cf ? '' : 'ready empty'}" data-i="${i}" alt="" ${v.cf ? '' : 'src="data:image/gif;base64,R0lGODlhAQABAAAAACH5BAEKAAEALAAAAAABAAEAAAICTAEAOw=="'}>${v.pc > 1 ? `<span class="pcnt">${v.pc} 張</span>` : ''}</div>
<div class="info"><div class="line1"><span class="status ${esc(stText)}">${esc(stText)}</span>${v.company !== S.ws ? '<span class="tag">合作</span>' : ''}${d !== '' && v.status !== '已售出' ? `<span class="right">${ageHtml(d)}</span>` : ''}</div>
<div class="title">${esc(vehicleName(v))}</div><div class="sub">${miles(v.mileage)} · ${has(v.cc) ? esc(v.cc) + ' cc' : '—'} · ${txt(v.color)}</div>
<div class="sub">${esc(v.companyName)}${v.location ? ' · ' + esc(v.location) : ''}</div>${priceHtml(v)}</div></article>`;
}
function priceHtml(v, cls = '') {
  if (has(v.special)) return `<div class="price sale ${cls}"><span class="num">${fmt(v.special)}</span><span class="unit">萬</span>${has(v.price) ? `<s>${fmt(v.price)} 萬</s>` : ''}</div>`;
  if (has(v.price)) return `<div class="price ${cls}"><span class="num">${fmt(v.price)}</span><span class="unit">萬</span></div>`;
  return '<div class="price"><span class="none">未定價</span></div>';
}
function drawList() {
  const list = filtered(), shown = list.slice(0, fs.limit), r = $('results');
  $('count').textContent = `共 ${list.length} 台`;
  r.className = 'list ' + (S.layout === 'grid' ? 'grid' : '');
  r.innerHTML = shown.map(cardHtml).join('') || `<div class="empty">沒有符合條件的車源<br><span class="small">${S.all.length ? '調整上方篩選條件試試看' : '還沒有車源，按下方「新增」建立第一台'}</span></div>`;
  $('more').hidden = list.length <= fs.limit;
  r.querySelectorAll('article').forEach((el, i) => {
    const v = shown[i], im = el.querySelector('img');
    if (v.cf) { im.loading = 'lazy'; setImg(im, v.cf, 'w480', () => gasImage(v.company, v.id, v.cid)); }
    el.onclick = () => { S.scrollY = window.scrollY; go(`car/${v.company}/${v.id}`); };
    el.onkeydown = e => { if (e.key === 'Enter') el.click(); };
  });
}
