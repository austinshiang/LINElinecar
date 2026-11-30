'use strict';
/* 新增／編輯車輛：選照片 → 按一次「上傳並發布」→ 完成提示。沒有草稿、沒有逐張指定位置。 */
const FIELD_DEFS = [
  ['brand', '廠牌', 'select'], ['model', '型號', 'text'], ['year', '年份', 'number'], ['cc', '排氣量（cc）', 'number'],
  ['color', '顏色', 'text'], ['mileage', '里程（萬 km）', 'number'], ['price', '開價（萬元）', 'number'], ['special', '特惠價（萬元）', 'number'],
  ['location', '在庫位子', 'select'], ['purchase', '購入日期', 'date'], ['panorama', '360 全景網址', 'url']
];
const MAX_BYTES = 12 * 1024 * 1024;

const BRAND_PRESET = ['Toyota', 'Lexus', 'Honda', 'Nissan', 'Mazda', 'Mitsubishi', 'Subaru', 'Suzuki', 'Ford', 'Hyundai', 'Kia', 'Volkswagen', 'Audi', 'BMW', 'Mercedes-Benz', 'Volvo', 'Porsche', 'MINI', 'Tesla', 'Luxgen', 'Skoda', 'Peugeot', 'Land Rover', 'Jaguar', 'Jeep'];
const normKey = t => String(t || '').toLowerCase().replace(/[\s\-_.]/g, '');
async function ensureAll() { if (!S.all.length) { try { S.all = await api('list'); S.allAt = Date.now(); } catch (e) { } } }
/* 下拉選項：既有資料＋預設清單，同樣的東西只會有一種寫法 */
function optionLists() {
  const own = S.all.filter(v => v.company === S.ws), uniqBy = arr => { const m = new Map(); arr.filter(Boolean).forEach(t => { const k = normKey(t); if (!m.has(k)) m.set(k, String(t).trim()); }); return [...m.values()].sort((a, b) => a.localeCompare(b, 'zh-TW')); };
  return { brand: uniqBy([...own.map(v => v.brand), ...BRAND_PRESET]), location: uniqBy(own.map(v => v.location)) };
}
async function viewNew() { if (!canEdit()) throw Error('你沒有建檔權限'); const n = begin(loadingHtml('新增車源')); await ensureAll(); if (stale(n)) return; renderForm({}, []); }
async function viewEdit(id) {
  if (!canEdit()) throw Error('你沒有編輯權限');
  const n = begin(loadingHtml('編輯車源'));
  const d = await api('detail', { owner: S.ws, id }); await ensureAll(); if (stale(n)) return;
  if (!d.canEdit) throw Error('你沒有編輯這台車的權限');
  renderForm(d.vehicle, d.photos);
}

/* 舊版 LINE／WebView 沒有 crypto.randomUUID，這裡不依賴它（後端要求 16～100 碼英數與 -） */
function uid() {
  try { if (crypto.randomUUID) return crypto.randomUUID(); } catch (e) { }
  const b = new Uint8Array(16); try { crypto.getRandomValues(b); } catch (e) { for (let i = 0; i < 16; i++) b[i] = Math.random() * 256; }
  return [...b].map(x => x.toString(16).padStart(2, '0')).join('') + Date.now().toString(36);
}
const mimeOf = f => f.type || ({ heic: 'image/heic', heif: 'image/heif', jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', webp: 'image/webp', gif: 'image/gif', pdf: 'application/pdf' }[(f.name.split('.').pop() || '').toLowerCase()] || '');

async function decodeImage(file) {
  if (window.createImageBitmap) { try { const b = await createImageBitmap(file); return { src: b, w: b.width, h: b.height, free: () => b.close && b.close() }; } catch (e) { } }
  const url = URL.createObjectURL(file), im = new Image(); im.src = url;
  try { await im.decode(); } catch (e) { URL.revokeObjectURL(url); throw e; }
  return { src: im, w: im.naturalWidth, h: im.naturalHeight, free: () => URL.revokeObjectURL(url) };
}
async function drawScaled(file, max, q) {
  const im = await decodeImage(file);
  try {
    const r = Math.min(1, max / Math.max(im.w, im.h)), c = document.createElement('canvas');
    c.width = Math.max(1, Math.round(im.w * r)); c.height = Math.max(1, Math.round(im.h * r));
    const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.drawImage(im.src, 0, 0, c.width, c.height);
    const out = q ? await canvasBlob(c, q) : c.toDataURL('image/jpeg', .6); c.width = c.height = 0; return out;
  } finally { im.free(); }
}
/* 預設一律壓縮（長邊 2560px）：手機照片動輒 5～12 MB，不壓縮很容易逾時或記憶體不足 */
async function prepareBlob(file) {
  if (!file.type || /^image\//.test(file.type)) {
    try { const b = await drawScaled(file, 2560, .86); if (b.size < file.size || file.size > MAX_BYTES) return b; } catch (e) { /* 解不開（如 HEIC）就用原檔 */ }
  }
  return file;
}
/* 縮圖一張一張產生，避免一次解碼幾十張大圖讓手機記憶體爆掉 */
let thumbChain = Promise.resolve();
const thumbOf = file => (thumbChain = thumbChain.then(() => drawScaled(file, 200, 0).catch(() => '')));

const OTHER = '__other__';
function selectField(k, label, val) {
  const opts = optionLists()[k], cur = String(val || '').trim(), hit = opts.find(o => normKey(o) === normKey(cur)), other = cur && !hit;
  return `<label class="ownsel ${other ? 'other' : ''}" id="w_${k}">${label}<select id="s_${k}"><option value="">請選擇</option>${opts.map(o => `<option value="${esc(o)}" ${hit === o ? 'selected' : ''}>${esc(o)}</option>`).join('')}<option value="${OTHER}" ${other ? 'selected' : ''}>其他（自行輸入）</option></select><input id="o_${k}" maxlength="40" placeholder="${opts.length ? '沒有適合的選項，請輸入' : '目前沒有選項，請輸入'}${label}" value="${other ? esc(cur) : ''}"></label>`;
}
function selectValue(k) {
  const sel = $('s_' + k).value; if (sel !== OTHER) return sel;
  const t = $('o_' + k).value.trim(), hit = optionLists()[k].find(o => normKey(o) === normKey(t));
  return hit || t; // 手動輸入的內容若和既有選項只差大小寫／空白，直接用既有寫法
}
function renderForm(v, existing) {
  let cur = v, queue = [], busy = false, batch = [], wake = null;
  let ex = existing.filter(p => p.kind === 'photo').map(p => ({ ...p, remove: false, slot0: p.slot }));
  let cx = existing.filter(p => p.kind === 'cert' && p.slot !== '行照').map(p => ({ ...p, remove: false }));
  let lic = existing.find(p => p.kind === 'cert' && p.slot === '行照') || null, licHide0 = lic ? !!lic.hidden : true, licRemove = false;

  app.innerHTML = `<h1>${v.id ? '編輯車源' : '新增車源'}</h1>
<div class="panel two">${v.id ? `<div class="span2 small">車輛編碼：<b>${esc(v.id)}</b></div>` : '<label class="span2">車輛編碼（留白自動產生）<input id="f_id" maxlength="40" placeholder="例：V2611-001"></label>'}
${FIELD_DEFS.map(([k, t, type]) => type === 'select' ? selectField(k, t, v[k]) : `<label class="${k === 'panorama' ? 'span2' : ''}">${t}<input id="f_${k}" type="${type}" ${type === 'number' ? 'step="any" min="0" inputmode="decimal"' : ''} value="${esc(v[k] ?? '')}"></label>`).join('')}
<label class="span2">販售狀態<select id="f_status">${STATUSES.map(s => `<option ${s === (v.status || '在庫') ? 'selected' : ''}>${s}</option>`).join('')}</select></label><div class="span2 small" id="soldInfo"></div></div>
<div class="panel"><label>重點配備<textarea id="f_equipment" rows="3">${esc(v.equipment || '')}</textarea></label><label style="margin-top:10px">備註<textarea id="f_notes" rows="3">${esc(v.notes || '')}</textarea></label>
<label class="check"><input type="checkbox" id="f_shared" ${!v.id || yes(v.shared) ? 'checked' : ''}>共享給合作車行</label><label class="check"><input type="checkbox" id="f_certShared" ${yes(v.certShared) ? 'checked' : ''}>合作車行可查看認證書</label></div>
<div class="panel"><h2>照片</h2>
<input type="file" id="pick" multiple accept="image/*" hidden><button id="pickBtn" class="full primary">選擇照片（可一次多選）</button>
<p class="small">建議拍：車頭、車尾、儀表板、內裝、左右側、引擎室。順序不拘、沒拍齊也沒關係；第一張預設是封面，可點「設為封面」更換。</p>
<div class="pgrid" id="pgrid"></div></div>
<div class="panel"><h2>認證書</h2><input type="file" id="certPick" multiple accept="image/*,application/pdf" hidden><button id="certBtn" class="full">選擇認證書（圖片或 PDF）</button><div id="certList"></div></div>
<div class="panel"><h2>行照</h2><input type="file" id="licPick" accept="image/*,application/pdf" hidden><button id="licBtn" class="full">選擇行照（圖片或 PDF，只留最新一份）</button><div id="licBox"></div>
<label class="check"><input type="checkbox" id="licHide">隱藏行照（只有本車行負責人看得到）</label></div>
<div class="bar" id="upBar" hidden><i></i></div>
<button id="go" class="primary full">${v.id ? '儲存並更新' : '上傳並發布'}</button><button id="cancel" class="full">返回</button>${v.id ? '<button id="del" class="danger full" style="margin-top:18px">刪除這台車</button>' : ''}`;

  /* 狀態變更一律彈出提示；改成「已售出」才問成交日期（退車時可改回其他狀態，成交日期會清除） */
  let status0 = v.status || '在庫', soldDate = v.sold || '';
  const drawSold = () => { $('soldInfo').innerHTML = status0 === '已售出' ? `成交日期：<b>${esc(soldDate || '—')}</b> <button id="soldEdit" style="min-height:30px;padding:2px 10px;font-size:13px">修改</button>` : ''; if ($('soldEdit')) $('soldEdit').onclick = () => askSold(false); };
  function askSold(revertOnCancel) {
    const close = openPanel(`<h2>成交日期</h2><p class="small">請選擇這台車的成交日期。</p><input type="date" id="soldIn" value="${esc(soldDate || todayStr())}"><div class="row" style="margin-top:12px"><button id="soldOk" class="primary spacer">確認</button><button id="soldNo" class="spacer">取消</button></div>`);
    const cancel = () => { close(); if (revertOnCancel) { $('f_status').value = status0; drawSold(); } };
    $('sheet').onclick = e => { if (e.target === $('sheet')) cancel(); };
    $('soldNo').onclick = cancel;
    $('soldOk').onclick = () => { const d = $('soldIn').value; if (!d) { msg('請選擇成交日期', 'err'); return; } soldDate = d; status0 = '已售出'; $('f_status').value = status0; close(); drawSold(); };
  }
  $('f_status').onchange = e => {
    const to = e.target.value, from = status0;
    if (to === from) return;
    if (to === '已售出') { askSold(true); return; }
    if (cur.id || from === '已售出') {
      const msgText = from === '已售出' ? `確定把「已售出」改回「${to}」嗎？（例如退車）\n成交日期會被清除。` : `確定把狀態從「${from}」改為「${to}」嗎？`;
      if (!confirm(msgText)) { e.target.value = from; return; }
    }
    status0 = to; if (from === '已售出') soldDate = ''; drawSold();
  };
  drawSold();
  const photoItems = () => [...ex.filter(x => !x.remove), ...queue.filter(q => q.kind === 'photo')];
  const setCover = item => photoItems().forEach(o => { o.slot = o === item ? '封面' : (o.slot === '封面' ? '其他' : o.slot); });
  const ensureCover = () => { const all = photoItems(); if (all.length && !all.some(p => p.slot === '封面')) all[0].slot = '封面'; };
  const setState = (q, t) => { q.state = t; document.querySelectorAll(`[data-st="${q.id}"]`).forEach(e => e.textContent = t); };

  function drawLists() {
    ensureCover();
    $('pgrid').innerHTML = ex.map((x, i) => `<div class="pt ${x.remove ? 'rm' : ''}"><div class="pimg"><img data-ex="${i}" alt="">${x.slot === '封面' && !x.remove ? '<span class="pcover">封面</span>' : ''}</div><div class="prow2">${x.remove ? '' : `<button data-ex-cover="${i}" ${x.slot === '封面' ? 'disabled' : ''}>設為封面</button>`}<button data-ex-del="${i}" class="${x.remove ? '' : 'danger'}">${x.remove ? '還原' : '刪除'}</button></div></div>`).join('')
      + queue.filter(q => q.kind === 'photo').map(q => `<div class="pt"><div class="pimg">${q.thumb ? `<img src="${q.thumb}" alt="">` : `<span class="ficon">${ICON.file}</span>`}${q.slot === '封面' ? '<span class="pcover">封面</span>' : ''}${busy || q.state !== '待上傳' ? `<span class="pstate" data-st="${q.id}">${esc(q.state)}</span>` : ''}</div><div class="prow2">${busy ? '' : `<button data-q-cover="${q.id}" ${q.slot === '封面' ? 'disabled' : ''}>設為封面</button><button data-q-del="${q.id}">移除</button>`}</div></div>`).join('');
    $('pgrid').querySelectorAll('img[data-ex]').forEach(im => { const x = ex[+im.dataset.ex]; if (x.fid) setImg(im, x.fid, 'w160', () => gasImage(S.ws, cur.id, x.id)); });
    $('pgrid').querySelectorAll('[data-ex-cover]').forEach(b => b.onclick = () => { if (!busy) { setCover(ex[+b.dataset.exCover]); drawLists(); } });
    $('pgrid').querySelectorAll('[data-ex-del]').forEach(b => b.onclick = () => { if (!busy) { const x = ex[+b.dataset.exDel]; x.remove = !x.remove; if (x.remove && x.slot === '封面') x.slot = '其他'; drawLists(); } });
    $('pgrid').querySelectorAll('[data-q-cover]').forEach(b => b.onclick = () => { if (!busy) { setCover(queue.find(q => q.id === b.dataset.qCover)); drawLists(); } });
    $('pgrid').querySelectorAll('[data-q-del]').forEach(b => b.onclick = () => { if (!busy) { queue = queue.filter(q => q.id !== b.dataset.qDel); drawLists(); } });
    $('certList').innerHTML = cx.map((x, i) => `<div class="prow ${x.remove ? 'rm' : ''}"><span class="pthumb ficon">${ICON.file}</span><div class="pmeta"><div class="small pname">${esc(x.name)}</div></div><button data-cx-del="${i}" class="${x.remove ? '' : 'danger'}">${x.remove ? '還原' : '刪除'}</button></div>`).join('')
      + queue.filter(q => q.kind === 'cert' && !q.lic).map(q => `<div class="prow"><span class="pthumb ficon">${ICON.file}</span><div class="pmeta"><div class="small pname">${esc(q.file.name)}</div><div class="small" data-st="${q.id}">${esc(q.state)}</div></div>${busy ? '' : `<button data-q-del="${q.id}">移除</button>`}</div>`).join('');
    $('certList').querySelectorAll('[data-cx-del]').forEach(b => b.onclick = () => { if (!busy) { const x = cx[+b.dataset.cxDel]; x.remove = !x.remove; drawLists(); } });
    $('certList').querySelectorAll('[data-q-del]').forEach(b => b.onclick = () => { if (!busy) { queue = queue.filter(q => q.id !== b.dataset.qDel); drawLists(); } });
  }

  const licQ = () => queue.find(q => q.lic);
  function drawLic() {
    const q = licQ(), has = q || (lic && !licRemove);
    $('licBox').innerHTML = has ? `<div class="licbox prow" style="border:0"><span class="pthumb ficon">${ICON.file}</span><div class="pmeta"><div class="small pname">${esc(q ? q.file.name : lic.name)}</div><div class="small" ${q ? `data-st="${q.id}"` : ''}>${q ? esc(q.state) : '已上傳'}</div></div>${busy ? '' : '<button id="licDel" class="danger">移除</button>'}</div>` : '<p class="small">尚未上傳行照</p>';
    if ($('licDel')) $('licDel').onclick = () => { if (busy) return; if (q) queue = queue.filter(z => z !== q); else licRemove = true; drawLic(); };
  }
  $('licHide').checked = licHide0; $('licBtn').onclick = () => $('licPick').click();
  $('licPick').onchange = e => { const file = e.target.files[0]; e.target.value = ''; if (!file || busy) return; queue = queue.filter(q => !q.lic); queue.push({ id: uid(), file, kind: 'cert', lic: true, slot: '', state: '待上傳', thumb: '' }); drawLic(); };
  drawLic();
  function addFiles(files, kind) {
    if (busy) return; const fresh = [];
    for (const file of files) {
      if (queue.length + fresh.length >= 60) { msg('一次最多 60 個檔案', 'err'); break; }
      fresh.push({ id: uid(), file, kind, slot: '其他', state: '待上傳', thumb: '' });
    }
    queue.push(...fresh); drawLists();
    if (kind === 'photo') fresh.forEach(q => thumbOf(q.file).then(t => { if (t && queue.includes(q)) { q.thumb = t; if (!busy) drawLists(); } }));
  }
  $('pickBtn').onclick = () => $('pick').click(); $('certBtn').onclick = () => $('certPick').click();
  $('pick').onchange = e => { addFiles([...e.target.files], 'photo'); e.target.value = ''; };
  $('certPick').onchange = e => { addFiles([...e.target.files], 'cert'); e.target.value = ''; };
  ['brand', 'location'].forEach(k => { $('s_' + k).onchange = () => { $('w_' + k).classList.toggle('other', $('s_' + k).value === OTHER); if ($('s_' + k).value === OTHER) $('o_' + k).focus(); }; });
  drawLists();

  function readFields() {
    const x = {}; FIELD_DEFS.forEach(([k, , type]) => x[k] = type === 'select' ? selectValue(k) : $('f_' + k).value);
    ['status', 'equipment', 'notes'].forEach(k => x[k] = $('f_' + k).value);
    x.sold = x.status === '已售出' ? soldDate : '';
    ['shared', 'certShared'].forEach(k => x[k] = $('f_' + k).checked);
    if ($('f_id')) x.id = $('f_id').value.trim();
    return x;
  }

  /* 一個檔案：壓縮 → 上傳，失敗自動重試最多 3 次 */
  async function uploadOne(q) {
    let lastErr;
    for (let attempt = 1; attempt <= 3; attempt++) {
      try {
        setState(q, attempt > 1 ? `重試第 ${attempt} 次…` : '處理中…');
        const blob = q.kind === 'photo' ? await prepareBlob(q.file) : q.file;
        if (blob.size > MAX_BYTES) throw Object.assign(Error('檔案超過 12 MB'), { final: true });
        const mime = (blob.type || mimeOf(q.file) || (q.kind === 'photo' ? 'image/jpeg' : '')).toLowerCase();
        if (!mime) throw Object.assign(Error('無法辨識檔案格式'), { final: true });
        const b64 = await data64(blob); setState(q, '上傳中…');
        await api('upload', { id: cur.id, data: { photoId: q.id, kind: q.kind, slot: q.kind === 'photo' ? q.slot : (q.lic ? '行照' : ''), hidden: q.lic ? $('licHide').checked : undefined, name: q.file.name || 'photo.jpg', mime, b64 } },
          { progress: f => { q.pct = f; overall(); } });
        q.pct = 1; q.done = true; setState(q, '✓'); overall(); return;
      } catch (e) { lastErr = e; if (e.final || e.code === 'AUTH') break; await sleep(800 * attempt); }
    }
    throw lastErr;
  }
  function overall() {
    const bar = $('upBar'); if (!bar || !batch.length) return; bar.hidden = false;
    const tot = batch.reduce((a, q) => a + (q.file.size || 1), 0), got = batch.reduce((a, q) => a + (q.file.size || 1) * (q.pct || 0), 0);
    bar.firstElementChild.style.width = Math.max(2, got / tot * 100) + '%';
  }
  async function keepAwake(on) { try { if (on && navigator.wakeLock) wake = await navigator.wakeLock.request('screen'); else if (wake) { await wake.release(); wake = null; } } catch (e) { } }
  const leaveGuard = e => { e.preventDefault(); e.returnValue = ''; };
  const lock = on => { busy = on; ['go', 'cancel', 'pickBtn', 'certBtn'].forEach(k => { if ($(k)) $(k).disabled = on; }); };
  const finishBox = (title, lines, ok, buttons) => openPanel(`<div class="doneBox"><div class="doneIcon ${ok ? '' : 'warn'}">${ok ? '✓' : '!'}</div><h2>${esc(title)}</h2>${lines.map(l => `<p class="small">${esc(l)}</p>`).join('')}<div class="col">${buttons}</div></div>`);

  async function submit() {
    if (busy) return;
    const x = readFields(), pend = queue.filter(q => !q.done), wasNew = !cur.id;
    if (!x.brand || !x.model || !x.year || x.mileage === '' || x.price === '') throw Error('請填寫：廠牌、型號、年份、里程、開價');
    if (!photoItems().length) throw Error('請至少選擇一張照片');
    ensureCover(); lock(true); drawLists();
    window.addEventListener('beforeunload', leaveGuard); await keepAwake(true);
    const failed = []; let after = null;
    try {
      msg(wasNew ? '建立車輛資料…' : '儲存修改…', 'sticky');
      cur = await api('save', { id: cur.id || '', data: { ...x, id: cur.id ? undefined : x.id, version: cur.version } });
      const slots = {}, remove = [];
      ex.forEach(p => { if (p.remove) remove.push(p.id); else if (p.slot !== p.slot0) slots[p.id] = p.slot; });
      remove.push(...cx.filter(c => c.remove).map(c => c.id));
      const hide = {}; if (lic && !licQ()) { if (licRemove) remove.push(lic.id); else if ($('licHide').checked !== licHide0) hide[lic.id] = $('licHide').checked; }
      if (remove.length || Object.keys(slots).length || Object.keys(hide).length) after = { slots, remove, hide };
      batch = pend; let next = 0, finished = 0;
      const worker = async () => {
        while (next < pend.length) {
          const q = pend[next++];
          try { await uploadOne(q); } catch (e) { q.err = e.message; setState(q, '失敗'); failed.push(q); }
          finished++; msg(`上傳中 ${finished} / ${pend.length}`, 'sticky');
        }
      };
      await worker(); // 一次一個：避免手機頻寬與 Apps Script 同時處理太多造成逾時
      // 先上傳新照片、最後才整理舊照片，這樣不會因為中途失敗而把舊照片刪光
      if (after) { try { await api('managePhotos', { id: cur.id, data: after }); ex = ex.filter(p => !p.remove); ex.forEach(p => p.slot0 = p.slot); cx = cx.filter(c => !c.remove); if (lic && licRemove) lic = null; licHide0 = $('licHide').checked; } catch (e) { failed.push({ file: { name: '整理舊照片／封面' }, err: e.message }); } }
      queue = queue.filter(q => !q.done); detailCache.clear(); S.allAt = 0;
    } finally {
      msg(); window.removeEventListener('beforeunload', leaveGuard); keepAwake(false);
      if ($('go')) { lock(false); $('upBar').hidden = true; $('go').textContent = failed.length ? '重試上傳' : '儲存並更新'; drawLists(); }
    }
    const total = pend.length, id = cur.id, view = () => { closeOverlays(); go(`car/${S.ws}/${id}`, true); };
    if (!failed.length) {
      navigator.vibrate && navigator.vibrate(60);
      finishBox(wasNew ? '上傳完成，已發布' : '已儲存', [`${vehicleName(cur)}（${id}）`, total ? `共上傳 ${total} 個檔案` : '資料已更新'], true,
        `<button id="dView" class="primary full">查看這台車</button>${wasNew ? '<button id="dNew" class="full">再新增一台</button>' : ''}<button id="dList" class="full">回到車源列表</button>`);
      $('dView').onclick = view; if ($('dNew')) $('dNew').onclick = () => { closeOverlays(); go('new', true); }; $('dList').onclick = () => { closeOverlays(); go('list', true); };
    } else {
      const shown = failed.slice(0, 4).map(q => `${q.file.name}：${q.err}`);
      finishBox(`車輛已發布，但有 ${failed.length} 個檔案沒成功`, [`成功 ${Math.max(0, total - failed.length)} 個，失敗 ${failed.length} 個。`, ...shown, failed.length > 4 ? `…還有 ${failed.length - 4} 個` : ''].filter(Boolean), false,
        '<button id="dRetry" class="primary full">重試失敗的檔案</button><button id="dView" class="full">先查看這台車</button>');
      $('dRetry').onclick = () => { closeOverlays(); queue.forEach(q => { if (!q.done) q.state = '待上傳'; }); drawLists(); run(submit); };
      $('dView').onclick = view;
    }
  }
  bind('del', guard(async () => {
    if (!cur.id || busy) return;
    if (!confirm(`確定刪除「${vehicleName(cur)}」（${cur.id}）？\n車輛資料與已上傳的照片都會移除，無法復原。`)) return;
    msg('刪除中…', 'sticky'); await api('deleteVehicle', { id: cur.id }); detailCache.clear(); S.allAt = 0; msg('已刪除', 'ok'); go('list', true);
  }));
  bind('go', submit); bind('cancel', () => { if (!busy) back(); });
}
