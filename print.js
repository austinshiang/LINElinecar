'use strict';
/* 列印模式：先篩選＋勾選車輛 → 產生 A4 總表（一排 5 台）→ 列印／存成圖片／存成 PDF */
ICON.print = '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M6 9V3h12v6M6 18H4a1 1 0 0 1-1-1v-6a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v6a1 1 0 0 1-1 1h-2"/><rect x="6" y="14" width="12" height="7" rx="1"/></svg>';

const PF = { brand: new Set(), location: new Set(), status: new Set(['在庫', '已收訂', '即將到港']), company: new Set(), off: new Set() };
const vkey = v => v.company + '|' + v.id;
const PG = { W: 1240, H: 1754, M: 45, COLS: 5, GAP: 12, ROWGAP: 14 };

function printCandidates() {
  return S.all.filter(v => (!PF.brand.size || PF.brand.has(v.brand)) && (!PF.location.size || PF.location.has(v.location || '')) && (!PF.status.size || PF.status.has(v.status)) && (!PF.company.size || PF.company.has(v.company)))
    .sort((a, b) => String(a.brand).localeCompare(String(b.brand), 'zh-TW') || String(a.model).localeCompare(String(b.model), 'zh-TW') || (a.year || 0) - (b.year || 0));
}

function openPrint() {
  if (!S.all.length) { msg('目前沒有車輛資料可以列印', 'err'); return; }
  const close = openPanel('<div id="prRoot" style="display:flex;flex-direction:column;min-height:0;flex:1"></div>');
  const root = $('prRoot');
  const uniq = f => [...new Set(S.all.map(f).filter(Boolean))].sort((a, b) => String(a).localeCompare(String(b), 'zh-TW'));
  const companies = [...new Map(S.all.map(v => [v.company, v.companyName]))];
  const groups = [['brand', '廠牌', uniq(v => v.brand).map(x => [x, x])], ['location', '在庫位子', uniq(v => v.location).map(x => [x, x])], ['status', '售賣狀態', STATUSES.map(x => [x, x])], ...(companies.length > 1 ? [['company', '車商', companies]] : [])];

  function draw() {
    const list = printCandidates(), picked = list.filter(v => !PF.off.has(vkey(v)));
    root.innerHTML = `<h2>列印模式</h2><p class="small" style="margin:0 0 6px">不選＝全部。A4 一排 5 台，一頁約 25 台。</p>
<div style="overflow:auto;flex:1;min-height:0;-webkit-overflow-scrolling:touch">
${groups.map(([k, t, opts]) => `<div class="prg"><b class="small">${t}</b><div class="chips" style="flex-wrap:wrap">${opts.map(([v, n]) => `<button class="chip ${PF[k].has(v) ? 'on' : ''}" data-k="${k}" data-v="${esc(v)}">${esc(n)}</button>`).join('')}</div></div>`).join('')}
<div class="row" style="margin:10px 0 4px"><b>勾選車輛（${picked.length} / ${list.length} 台）</b><span class="spacer"></span><button id="prAll" style="min-height:32px">全選</button><button id="prNone" style="min-height:32px">全不選</button></div>
<div class="prlist">${list.map(v => `<label class="check prrow"><input type="checkbox" data-key="${esc(vkey(v))}" ${PF.off.has(vkey(v)) ? '' : 'checked'}><span>${esc(vehicleName(v))}<span class="small">　${esc(v.status)}${v.location ? '・' + esc(v.location) : ''}${companies.length > 1 ? '・' + esc(v.companyName) : ''}</span></span></label>`).join('') || '<div class="empty">沒有符合條件的車輛</div>'}</div></div>
<button id="prGo" class="primary full" ${picked.length ? '' : 'disabled'}>產生總表（${picked.length} 台）</button><button id="prClose" class="full">關閉</button>`;
    root.querySelectorAll('[data-k]').forEach(b => b.onclick = () => { const s = PF[b.dataset.k]; s.has(b.dataset.v) ? s.delete(b.dataset.v) : s.add(b.dataset.v); draw(); });
    root.querySelectorAll('[data-key]').forEach(b => b.onchange = () => { b.checked ? PF.off.delete(b.dataset.key) : PF.off.add(b.dataset.key); const n = list.filter(v => !PF.off.has(vkey(v))).length; $('prGo').disabled = !n; $('prGo').textContent = `產生總表（${n} 台）`; root.querySelector('b:not(.small)').textContent = `勾選車輛（${n} / ${list.length} 台）`; });
    $('prAll').onclick = () => { list.forEach(v => PF.off.delete(vkey(v))); draw(); };
    $('prNone').onclick = () => { list.forEach(v => PF.off.add(vkey(v))); draw(); };
    $('prClose').onclick = close;
    $('prGo').onclick = () => run(guard(async () => { await buildSheet(picked, root, draw, close); }));
  }
  draw();
}

/* ───── 繪製 ───── */
const fitText = (x, t, w) => { t = String(t ?? ''); if (x.measureText(t).width <= w) return t; while (t.length > 1 && x.measureText(t + '…').width > w) t = t.slice(0, -1); return t + '…'; };
const BADGE = { 已售出: '#d4342c', 已收訂: '#d98a00', 即將到港: '#2563eb' };

async function loadPrintImage(v) {
  if (!v.cf) return null;
  const load = src => new Promise((res, rej) => { const im = new Image(); im.crossOrigin = 'anonymous'; im.referrerPolicy = 'no-referrer'; im.onload = () => res(im); im.onerror = () => rej(Error('img')); im.src = src; });
  if (!loadPrintImage.bad) {
    try { const im = await load(gimg(v.cf, 'w480')); const t = document.createElement('canvas'); t.width = t.height = 1; t.getContext('2d').drawImage(im, 0, 0, 1, 1); t.toDataURL(); return im; }
    catch (e) { loadPrintImage.bad = true; } // 這個環境讀不到 CDN（CORS）：之後全部改走後端
  }
  try { const f = await api('file', { owner: v.company, id: v.id, data: { photo: v.cid, original: false } }); return await load(URL.createObjectURL(b64blob(f))); } catch (e) { return null; }
}

function drawCardOnPage(x, v, im, px, py, cw) {
  const ih = Math.round(cw * .75);
  x.fillStyle = '#f3f5f4'; x.fillRect(px, py, cw, ih);
  if (im) { const r = Math.max(cw / im.width, ih / im.height), sw = cw / r, sh = ih / r; x.drawImage(im, (im.width - sw) / 2, (im.height - sh) / 2, sw, sh, px, py, cw, ih); }
  else { x.fillStyle = '#aab3ae'; x.font = `600 16px ${FONT}`; x.textAlign = 'center'; x.fillText('無照片', px + cw / 2, py + ih / 2 + 6); x.textAlign = 'left'; }
  if (v.status !== '在庫') { x.font = `700 15px ${FONT}`; const t = v.status, w = x.measureText(t).width + 16; x.fillStyle = BADGE[t] || '#59655e'; x.fillRect(px, py, w, 26); x.fillStyle = '#fff'; x.fillText(t, px + 8, py + 19); }
  let y = py + ih + 24; x.fillStyle = '#14221b'; x.font = `800 18px ${FONT}`; x.fillText(fitText(x, `${v.brand} ${v.model}`, cw), px, y);
  y += 22; x.fillStyle = '#4b5a52'; x.font = `600 14px ${FONT}`; x.fillText(fitText(x, [v.year ? v.year + ' 年' : '', has(v.mileage) ? miles(v.mileage) : ''].filter(Boolean).join(' · '), cw), px, y);
  y += 20; x.fillStyle = '#7a867f'; x.font = `500 13px ${FONT}`; x.fillText(fitText(x, [v.color, v.location].filter(Boolean).join(' · ') || ' ', cw), px, y);
  y += 30;
  if (has(v.special)) { x.fillStyle = '#d4342c'; x.font = `800 24px ${FONT}`; const t = fmt(v.special); x.fillText(t, px, y); const w = x.measureText(t).width; x.font = `700 14px ${FONT}`; x.fillText('萬', px + w + 3, y); if (has(v.price)) { x.fillStyle = '#8a948e'; x.font = `500 13px ${FONT}`; const o = fmt(v.price) + ' 萬', ox = px + cw - x.measureText(o).width; x.fillText(o, ox, y); x.fillRect(ox, y - 5, x.measureText(o).width, 1.2); } }
  else if (has(v.price)) { x.fillStyle = '#0a7a4a'; x.font = `800 24px ${FONT}`; const t = fmt(v.price); x.fillText(t, px, y); const w = x.measureText(t).width; x.font = `700 14px ${FONT}`; x.fillText('萬', px + w + 3, y); }
  else { x.fillStyle = '#8a948e'; x.font = `600 16px ${FONT}`; x.fillText('未定價', px, y); }
}

async function renderPages(cars, onProgress) {
  const { W, H, M, COLS, GAP, ROWGAP } = PG, cw = (W - 2 * M - GAP * (COLS - 1)) / COLS, ch = Math.round(cw * .75) + 112, head = 70;
  const rows1 = Math.floor((H - M - head - 40 - 30) / (ch + ROWGAP)), rowsN = Math.floor((H - M - 40 - 30) / (ch + ROWGAP));
  const pages = []; let i = 0; const per = [];
  while (i < cars.length || !pages.length) { const rows = pages.length ? rowsN : rows1, n = rows * COLS; per.push(cars.slice(i, i + n)); i += n; pages.push(0); if (i >= cars.length) break; }
  const imgs = new Map(); let done = 0, q = 0; const flat = cars;
  const worker = async () => { while (q < flat.length) { const v = flat[q++]; imgs.set(vkey(v), await loadPrintImage(v)); onProgress(++done, flat.length); } };
  await Promise.all([worker(), worker(), worker(), worker()]);
  await document.fonts?.ready;
  const cn = S.me.memberships.find(m => m.id === S.ws)?.name || '', date = todayStr();
  const out = per.map((list, pi) => {
    const c = document.createElement('canvas'); c.width = W; c.height = H; const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, W, H); x.textBaseline = 'alphabetic';
    let top = M;
    if (pi === 0) { x.fillStyle = '#14221b'; x.font = `800 32px ${FONT}`; x.fillText(`${cn} 車源總表`, M, M + 28); x.fillStyle = '#7a867f'; x.font = `500 16px ${FONT}`; const t = `${date}　共 ${cars.length} 台`; x.fillText(t, W - M - x.measureText(t).width, M + 26); x.fillStyle = '#0a7a4a'; x.fillRect(M, M + 40, W - 2 * M, 3); top = M + head; }
    list.forEach((v, k) => { const col = k % COLS, row = Math.floor(k / COLS); drawCardOnPage(x, v, imgs.get(vkey(v)), M + col * (cw + GAP), top + row * (ch + ROWGAP), cw); });
    x.fillStyle = '#9aa59f'; x.font = `500 14px ${FONT}`; const f = `${pi + 1} / ${per.length}`; x.fillText(f, W / 2 - x.measureText(f).width / 2, H - 28);
    return c;
  });
  return out;
}

function makePdf(jpegs) {
  const enc = new TextEncoder(), parts = [], offs = []; let len = 0;
  const push = b => { const u = typeof b === 'string' ? enc.encode(b) : b; parts.push(u); len += u.length; };
  const obj = (i, fn) => { offs[i] = len; push(`${i} 0 obj\n`); fn(); push('\nendobj\n'); };
  push('%PDF-1.4\n'); const n = jpegs.length;
  obj(1, () => push('<< /Type /Catalog /Pages 2 0 R >>'));
  obj(2, () => push(`<< /Type /Pages /Kids [${jpegs.map((_, k) => `${3 + k * 3} 0 R`).join(' ')}] /Count ${n} >>`));
  jpegs.forEach((j, k) => {
    const p = 3 + k * 3, c = p + 1, im = p + 2, cs = 'q 595.28 0 0 841.89 0 0 cm /Im0 Do Q';
    obj(p, () => push(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595.28 841.89] /Resources << /XObject << /Im0 ${im} 0 R >> >> /Contents ${c} 0 R >>`));
    obj(c, () => push(`<< /Length ${cs.length} >>\nstream\n${cs}\nendstream`));
    obj(im, () => { push(`<< /Type /XObject /Subtype /Image /Width ${j.w} /Height ${j.h} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${j.u8.length} >>\nstream\n`); push(j.u8); push('\nendstream'); });
  });
  const total = 3 + n * 3, xref = len; push(`xref\n0 ${total}\n0000000000 65535 f \n`);
  for (let i = 1; i < total; i++) push(String(offs[i]).padStart(10, '0') + ' 00000 n \n');
  push(`trailer\n<< /Size ${total} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF`);
  return new Blob(parts, { type: 'application/pdf' });
}

async function buildSheet(cars, root, back2filters, close) {
  root.innerHTML = '<h2>產生中…</h2><p class="small" id="prProg">載入照片 0 / ' + cars.length + '</p><div class="bar"><i id="prBar" style="width:2%"></i></div>';
  const canvases = await renderPages(cars, (d, t) => { if ($('prProg')) { $('prProg').textContent = `載入照片 ${d} / ${t}`; $('prBar').style.width = Math.max(2, d / t * 100) + '%'; } });
  let blobs;
  try { blobs = await Promise.all(canvases.map(c => canvasBlob(c, .9))); }
  catch (e) { throw Error('照片來源不允許輸出圖片，請在「我的帳號」勾選「原圖下載一律走原始檔案」後重試'); }
  const urls = blobs.map(b => URL.createObjectURL(b)), stamp = todayStr().replace(/-/g, '');
  root.innerHTML = `<h2>預覽（共 ${blobs.length} 頁）</h2><div style="overflow:auto;flex:1;min-height:0">${urls.map((u, i) => `<img src="${u}" alt="第 ${i + 1} 頁" style="width:100%;border:1px solid var(--line);margin-bottom:10px;background:#fff">`).join('')}</div>
<div class="row" style="gap:8px;margin-top:8px"><button id="pvPrint" class="primary spacer">列印</button><button id="pvImg" class="spacer">存成圖片</button><button id="pvPdf" class="spacer">存成 PDF</button></div><button id="pvBack" class="full">返回修改篩選</button><button id="pvClose" class="full">關閉</button>`;
  const names = i => `車源總表_${stamp}_${i + 1}.jpg`;
  $('pvImg').onclick = () => saveBlobs(blobs.map((b, i) => ({ blob: b, name: names(i) })));
  $('pvPdf').onclick = async () => {
    const js = await Promise.all(blobs.map(async (b, i) => ({ u8: new Uint8Array(await b.arrayBuffer()), w: canvases[i].width, h: canvases[i].height })));
    saveBlobs([{ blob: makePdf(js), name: `車源總表_${stamp}.pdf` }]);
  };
  $('pvPrint').onclick = () => {
    if (inClient()) { msg('LINE 裡無法直接列印：請按「存成 PDF」後用手機列印，或存成圖片傳到電腦列印', 'sticky'); return; }
    let a = $('printArea'); if (!a) { a = document.createElement('div'); a.id = 'printArea'; document.body.appendChild(a); }
    a.innerHTML = urls.map(u => `<img src="${u}" alt="">`).join('');
    const imgs = [...a.querySelectorAll('img')]; Promise.all(imgs.map(im => im.decode ? im.decode().catch(() => { }) : 0)).then(() => { window.print(); });
  };
  $('pvBack').onclick = () => { urls.forEach(u => URL.revokeObjectURL(u)); back2filters(); };
  $('pvClose').onclick = close;
}
