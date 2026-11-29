'use strict';
/* 新增／編輯車輛、照片位置模板上傳、試算表批次匯入 */
const FIELD_DEFS = [
  ['brand', '廠牌', 'text'], ['model', '型號', 'text'], ['year', '年份', 'number'], ['cc', '排氣量（cc）', 'number'],
  ['color', '顏色', 'text'], ['mileage', '里程（萬 km）', 'number'], ['price', '開價（萬元）', 'number'], ['special', '特惠價（萬元）', 'number'],
  ['location', '在庫位子', 'text'], ['purchase', '購入日期', 'date'], ['sold', '成交日期', 'date'], ['panorama', '360 全景網址', 'url']
];
const PICK_SLOTS = SLOTS.filter(s => s !== '其他');

async function viewNew() { if (!canEdit()) throw Error('你沒有建檔權限'); begin(); renderForm({}, []); }
async function viewEdit(id) {
  if (!canEdit()) throw Error('你沒有編輯權限');
  const n = begin(loadingHtml('編輯車源'));
  const d = await api('detail', { owner: S.ws, id }); if (stale(n)) return;
  if (!d.canEdit) throw Error('你沒有編輯這台車的權限');
  renderForm(d.vehicle, d.photos);
}

async function shrinkImage(file, max, q) {
  const url = URL.createObjectURL(file);
  try {
    const im = new Image(); im.src = url; await im.decode();
    const r = Math.min(1, max / Math.max(im.naturalWidth, im.naturalHeight));
    if (r === 1 && file.size < 1.5 * 1024 * 1024 && file.type === 'image/jpeg') return file;
    const c = document.createElement('canvas'); c.width = Math.round(im.naturalWidth * r); c.height = Math.round(im.naturalHeight * r);
    const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.drawImage(im, 0, 0, c.width, c.height);
    const b = await canvasBlob(c, q); return b.size < file.size || r < 1 ? b : file;
  } finally { URL.revokeObjectURL(url); }
}
const mimeOf = f => f.type || ({ heic: 'image/heic', heif: 'image/heif', jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', webp: 'image/webp', pdf: 'application/pdf' }[(f.name.split('.').pop() || '').toLowerCase()] || '');

function renderForm(v, existing) {
  const n = S.screen; let cur = v;
  const isNew = !v.id;
  let ex = existing.filter(p => p.kind === 'photo').map(p => ({ ...p, remove: false, slot0: p.slot }));
  let cx = existing.filter(p => p.kind === 'cert').map(p => ({ ...p, remove: false }));
  let queue = [];
  const slotOpts = cur => SLOTS.map(s => `<option ${s === cur ? 'selected' : ''}>${s}</option>`).join('');

  app.innerHTML = `<h1>${isNew ? '新增車源' : '編輯車源'}</h1>
${isNew ? `<div class="panel import"><b>已有大量車輛資料？</b><p class="small">在 Google 試算表輸入文字、貼上雲端硬碟照片連結，一次匯入多台車。</p><button id="openImport" class="full">從試算表批次匯入</button></div>` : ''}
<div class="panel two">${isNew ? '<label class="span2">車輛編碼（留白自動產生）<input id="f_id" maxlength="40" placeholder="例：V2611-001"></label>' : `<div class="span2 small">車輛編碼：<b>${esc(v.id)}</b></div>`}
${FIELD_DEFS.map(([k, t, type]) => `<label class="${k === 'panorama' ? 'span2' : ''}">${t}<input id="f_${k}" type="${type}" ${type === 'number' ? 'step="any" min="0" inputmode="decimal"' : ''} value="${esc(v[k] ?? '')}"></label>`).join('')}
<label class="span2">販售狀態<select id="f_status">${STATUSES.map(s => `<option ${s === (v.status || '在庫') ? 'selected' : ''}>${s}</option>`).join('')}</select></label></div>
<div class="panel"><label>重點配備<textarea id="f_equipment" rows="3">${esc(v.equipment || '')}</textarea></label><label style="margin-top:10px">備註<textarea id="f_notes" rows="3">${esc(v.notes || '')}</textarea></label>
<label class="check"><input type="checkbox" id="f_shared" ${isNew || yes(v.shared) ? 'checked' : ''}>共享給合作車行</label><label class="check"><input type="checkbox" id="f_certShared" ${yes(v.certShared) ? 'checked' : ''}>合作車行可查看認證書</label></div>
<div class="panel"><h2>照片</h2><div class="slotbar" id="slotbar"></div>
<input type="file" id="pick" multiple accept="image/*" hidden><button id="pickBtn" class="full primary">選擇照片（可一次多選）</button>
<p class="small">選好後會依序自動指定「封面、車頭、車尾…」，可在每張照片上改位置。要發布前請先拍齊必拍位置。</p>
<label class="check"><input type="checkbox" id="shrink">壓縮後上傳（長邊 2560px，較快、較省流量）</label>
<div id="exList"></div><div id="queue"></div><div class="bar" id="upBar" hidden><i></i></div></div>
<div class="panel"><h2>認證書</h2><input type="file" id="certPick" multiple accept="image/*,application/pdf" hidden><button id="certBtn" class="full">選擇認證書（圖片或 PDF）</button><div id="certList"></div></div>
<button id="draft" class="full">${yes(v.published) ? '儲存修改' : '保存草稿'}</button>${yes(v.published) ? '' : '<button id="publish" class="primary full">正式發布</button>'}<button id="cancel" class="full">返回</button>`;

  /* ── 位置指派：每個位置只能一張（其他不限），衝突時舊的自動改為「其他」 ── */
  const photosNow = () => [...ex.filter(x => !x.remove), ...queue.filter(q => q.kind === 'photo')];
  function setSlot(item, slot) {
    if (slot !== '其他') photosNow().forEach(o => { if (o !== item && o.slot === slot) { o.slot = '其他'; } });
    item.slot = slot;
  }
  function autoAssign(items) {
    items.forEach(it => { const free = PICK_SLOTS.find(s => !photosNow().some(o => o !== it && o.slot === s)); setSlot(it, free || '其他'); });
  }
  function drawSlotbar() {
    $('slotbar').innerHTML = PICK_SLOTS.map(s => { const ok = photosNow().some(p => p.slot === s), need = REQUIRED_SLOTS.includes(s); return `<span class="sl ${ok ? 'ok' : need ? 'need' : ''}">${ok ? '✓' : '○'} ${esc(s)}</span>`; }).join('');
  }
  function drawLists() {
    $('exList').innerHTML = ex.map((x, i) => `<div class="prow ${x.remove ? 'rm' : ''}"><img class="pthumb" data-ex="${i}" alt=""><div class="pmeta"><div class="small pname">${esc(x.name)}</div><select data-ex-slot="${i}" ${x.remove ? 'disabled' : ''}>${slotOpts(x.slot)}</select></div><button data-ex-del="${i}" class="${x.remove ? '' : 'danger'}">${x.remove ? '還原' : '刪除'}</button></div>`).join('');
    $('exList').querySelectorAll('img[data-ex]').forEach(im => { const x = ex[+im.dataset.ex]; if (x.fid) setImg(im, x.fid, 'w160', () => gasImage(S.ws, cur.id, x.id)); });
    $('exList').querySelectorAll('[data-ex-slot]').forEach(s => s.onchange = () => { setSlot(ex[+s.dataset.exSlot], s.value); drawAll(); });
    $('exList').querySelectorAll('[data-ex-del]').forEach(b => b.onclick = () => { if (S.busy) return; const x = ex[+b.dataset.exDel]; x.remove = !x.remove; drawAll(); });
    $('queue').innerHTML = queue.filter(q => q.kind === 'photo').map(q => `<div class="prow" id="q_${q.id}"><img class="pthumb" src="${q.url}" alt=""><div class="pmeta"><div class="small pname">${esc(q.file.name)}</div><select data-q-slot="${q.id}">${slotOpts(q.slot)}</select><div class="small qstate">${esc(q.state)}</div></div><button data-q-del="${q.id}">移除</button></div>`).join('');
    $('queue').querySelectorAll('[data-q-slot]').forEach(s => s.onchange = () => { setSlot(queue.find(q => q.id === s.dataset.qSlot), s.value); drawAll(); });
    $('queue').querySelectorAll('[data-q-del]').forEach(b => b.onclick = () => { if (S.busy) return; queue = queue.filter(q => q.id !== b.dataset.qDel); drawAll(); });
    $('queue').querySelectorAll('img').forEach(im => im.onerror = () => { im.onerror = null; im.classList.add('broken'); });
    $('certList').innerHTML = cx.map((x, i) => `<div class="prow ${x.remove ? 'rm' : ''}"><span class="pthumb ficon">${ICON.file}</span><div class="pmeta"><div class="small pname">${esc(x.name)}</div></div><button data-cx-del="${i}" class="${x.remove ? '' : 'danger'}">${x.remove ? '還原' : '刪除'}</button></div>`).join('')
      + queue.filter(q => q.kind === 'cert').map(q => `<div class="prow" id="q_${q.id}"><span class="pthumb ficon">${ICON.file}</span><div class="pmeta"><div class="small pname">${esc(q.file.name)}</div><div class="small qstate">${esc(q.state)}</div></div><button data-q-del="${q.id}">移除</button></div>`).join('');
    $('certList').querySelectorAll('[data-cx-del]').forEach(b => b.onclick = () => { if (S.busy) return; const x = cx[+b.dataset.cxDel]; x.remove = !x.remove; drawAll(); });
    $('certList').querySelectorAll('[data-q-del]').forEach(b => b.onclick = () => { if (S.busy) return; queue = queue.filter(q => q.id !== b.dataset.qDel); drawAll(); });
  }
  const drawAll = () => { drawSlotbar(); drawLists(); };
  const setState = (q, t) => { q.state = t; const el = document.querySelector(`#q_${q.id} .qstate`); if (el) el.textContent = t; };

  const addFiles = (files, kind) => {
    if (S.busy) return; const fresh = [];
    for (const file of files) { if (queue.length + fresh.length >= 60) { msg('一次最多 60 個檔案', 'err'); break; } fresh.push({ id: crypto.randomUUID(), file, kind, slot: '其他', state: '待上傳', url: kind === 'photo' ? URL.createObjectURL(file) : '', pct: 0 }); }
    queue.push(...fresh); if (kind === 'photo') autoAssign(fresh); drawAll();
  };
  $('pickBtn').onclick = () => $('pick').click(); $('certBtn').onclick = () => $('certPick').click();
  $('pick').onchange = e => { addFiles([...e.target.files], 'photo'); e.target.value = ''; };
  $('certPick').onchange = e => { addFiles([...e.target.files], 'cert'); e.target.value = ''; };
  $('shrink').checked = !!ls.get('shrink'); $('shrink').onchange = e => ls.set('shrink', e.target.checked);
  drawAll();

  function readFields() {
    const x = {}; FIELD_DEFS.forEach(([k]) => x[k] = $('f_' + k).value);
    ['status', 'equipment', 'notes'].forEach(k => x[k] = $('f_' + k).value);
    ['shared', 'certShared'].forEach(k => x[k] = $('f_' + k).checked);
    if (isNew) x.id = $('f_id').value.trim();
    return x;
  }

  async function uploadOne(q) {
    setState(q, '處理中…');
    let blob = q.file; const shrink = $('shrink').checked, big = q.file.size > 12 * 1024 * 1024;
    if (q.kind === 'photo' && (shrink || big) && /^image\/(jpeg|png|webp)$/.test(q.file.type)) { try { blob = await shrinkImage(q.file, shrink ? 2560 : 4096, shrink ? .86 : .9); } catch (e) { if (big) throw Error('超過 12 MB 且無法壓縮'); } }
    if (blob.size > 12 * 1024 * 1024) throw Error('超過 12 MB');
    const mime = blob.type || mimeOf(q.file); if (!mime) throw Error('無法辨識檔案格式');
    const b64 = await data64(blob); setState(q, '上傳中 0%');
    const p = await api('upload', { id: cur.id, data: { photoId: q.id, kind: q.kind, slot: q.kind === 'photo' ? q.slot : '', name: q.file.name, mime, b64 } }, { progress: f => { q.pct = f * .98; setState(q, `上傳中 ${Math.round(q.pct * 100)}%`); overall(); } });
    q.pct = 1; q.done = true; setState(q, '已保存'); overall(); return p;
  }
  function overall() {
    const bar = $('upBar'); if (!bar || !q0.length) return; bar.hidden = false;
    const tot = q0.reduce((a, q) => a + q.file.size, 0), got = q0.reduce((a, q) => a + q.file.size * (q.pct || 0), 0);
    bar.firstElementChild.style.width = Math.max(2, got / tot * 100) + '%';
  }
  let q0 = [];
  async function save(publish) {
    const x = readFields(), pend = queue.filter(q => !q.done), pendPhotos = pend.filter(q => q.kind === 'photo');
    if (publish) {
      if (!x.brand || !x.model || !x.year || x.mileage === '' || x.price === '') throw Error('正式發布需要填寫：廠牌、型號、年份、里程、開價');
      if (!ex.some(p => !p.remove) && !pendPhotos.length) throw Error('正式發布前請至少上傳一張照片');
      const miss = REQUIRED_SLOTS.filter(s => !photosNow().some(p => p.slot === s));
      if (miss.length && !confirm(`還缺少這些照片：${miss.join('、')}\n仍要發布嗎？`)) return;
    }
    ['draft', 'publish', 'cancel', 'pickBtn', 'certBtn'].forEach(k => { if ($(k)) $(k).disabled = true; });
    let bad = 0;
    try {
      cur = await api('save', { id: cur.id || '', data: { ...x, version: cur.version } });
      const slots = {}, remove = []; ex.forEach(p => { if (p.remove) remove.push(p.id); else if (p.slot !== p.slot0) slots[p.id] = p.slot; });
      remove.push(...cx.filter(c => c.remove).map(c => c.id));
      if (remove.length || Object.keys(slots).length) { await api('managePhotos', { id: cur.id, data: { slots, remove } }); ex = ex.filter(p => !p.remove); ex.forEach(p => p.slot0 = p.slot); cx = cx.filter(c => !c.remove); }
      q0 = pend; let next = 0;
      const worker = async () => { while (next < pend.length) { const q = pend[next++]; try { await uploadOne(q); } catch (e) { setState(q, '失敗：' + e.message); bad++; } } };
      await Promise.all([worker(), worker()]);
      pend.filter(q => q.done).forEach(q => { queue = queue.filter(z => z !== q); });
      detailCache.clear(); S.allAt = 0;
      if (bad) { drawAll(); msg(`${pend.length - bad} 個檔案已保存，${bad} 個失敗。按「${yes(cur.published) ? '儲存修改' : '保存草稿'}」可重試失敗的檔案。`, 'err'); return; }
      if (publish) { cur = await api('save', { id: cur.id, data: { ...x, version: cur.version, publish: true } }); detailCache.clear(); go(`car/${S.ws}/${cur.id}`, true); msg('已發布', 'ok'); }
      else { go('edit/' + cur.id, true); msg('已保存', 'ok'); }
    } finally { ['draft', 'publish', 'cancel', 'pickBtn', 'certBtn'].forEach(k => { if ($(k)) $(k).disabled = false; }); }
  }
  bind('draft', guard(() => save(false))); bind('publish', guard(() => save(true))); bind('cancel', () => { if (!S.busy) back(); });
  bind('openImport', () => openImport());
}

/* ───────── 試算表批次匯入 ───────── */
async function openImport() {
  msg('讀取匯入工作表…', 'sticky'); const info = await api('importInfo'); msg();
  const order = ['封面'].concat(SLOTS.filter(s => s !== '封面' && s !== '其他'));
  const close = openPanel(`<h2>從試算表批次匯入</h2><div class="steps"><div><b>1</b> 打開試算表的「批次匯入」工作表，一列一台車。</div><div><b>2</b> 照片請貼 Google 雲端硬碟的<b>分享連結</b>（設為「知道連結的任何人可檢視」）。「封面照片連結」放一張；「其他照片連結」可放多個或一個資料夾，依序當作 <i>${order.slice(1).join('、')}</i>，其餘為「其他」。</div><div><b>3</b> 回來按「開始匯入」，系統會把照片複製備份到車行資料夾。</div></div>
<div class="row" style="margin:10px 0"><button id="impOpen" class="spacer">開啟試算表</button><button id="impRefresh" class="spacer">重新計算</button></div>
<div class="tip" id="impInfo"></div><div class="bar" id="impBar" hidden><i></i></div><div class="sheet-body" id="impLog" style="max-height:30vh"></div>
<div class="row"><button id="impGo" class="primary spacer">開始匯入</button><button id="impClose" class="spacer">關閉</button></div>`);
  let pending = info.pending, running = false;
  const show = () => { $('impInfo').textContent = pending ? `有 ${pending} 列等待匯入（「匯入結果」欄是空白的列）。` : '目前沒有等待匯入的列。新增資料後按「重新計算」。'; $('impGo').disabled = !pending || running; };
  show();
  $('impOpen').onclick = () => { try { liff.openWindow({ url: info.sheetUrl, external: true }); } catch (e) { window.open(info.sheetUrl, '_blank'); } };
  $('impRefresh').onclick = () => run(async () => { pending = (await api('importInfo')).pending; show(); });
  $('impClose').onclick = () => { if (!running) close(); else msg('匯入進行中，請稍候', 'err'); };
  $('impGo').onclick = () => run(async () => {
    if (running) return; running = true; S.busy = true; $('impGo').disabled = true; const total = pending; let done = 0; $('impBar').hidden = false;
    try {
      while (pending > 0) {
        $('impInfo').textContent = `匯入中 ${done + 1} / ${total}（每台車約 10–30 秒，請勿關閉）`;
        const r = await api('importRun', { data: { max: 1 } });
        r.results.forEach(x => { const d = document.createElement('div'); d.className = 'small'; d.textContent = `第 ${x.row} 列：${x.result}`; $('impLog').append(d); });
        done += r.done; pending = r.remaining; $('impBar').firstElementChild.style.width = Math.max(3, done / total * 100) + '%';
        if (!r.done) break;
      }
      $('impInfo').textContent = `完成，共處理 ${done} 列。失敗的列請修正後清空「匯入結果」欄再匯入。`; S.allAt = 0; detailCache.clear();
    } finally { running = false; S.busy = false; $('impGo').disabled = !pending; }
  });
}
