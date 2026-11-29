'use strict';
/* 行銷圖卡：自動帶入封面、年份、廠牌、型號、里程、開價；可選特惠價與聯絡資訊；下載 JPG 或手機原生分享 */
function rr(x, X, Y, W, H, r) { x.beginPath(); x.moveTo(X + r, Y); x.arcTo(X + W, Y, X + W, Y + H, r); x.arcTo(X + W, Y + H, X, Y + H, r); x.arcTo(X, Y + H, X, Y, r); x.arcTo(X, Y, X + W, Y, r); x.closePath(); }
function wrapText(x, text, maxW, maxLines) {
  const tk = String(text || '').match(/[㐀-鿿]|[^\s㐀-鿿]+|\s+/g) || [], lines = []; let line = '';
  for (const t of tk) { if (x.measureText(line + t).width > maxW && line.trim()) { lines.push(line.trim()); line = t.trim() ? t : ''; } else line += t; }
  if (line.trim()) lines.push(line.trim());
  if (lines.length > maxLines) { lines.length = maxLines; let l = lines[maxLines - 1]; while (l && x.measureText(l + '…').width > maxW) l = l.slice(0, -1); lines[maxLines - 1] = l + '…'; }
  return lines;
}
function pill(x, text, X, Y, bg, fg, px = 28, padX = 22, H = 52) {
  x.font = `700 ${px}px ${FONT}`; const W = x.measureText(text).width + padX * 2;
  rr(x, X, Y, W, H, H / 2); x.fillStyle = bg; x.fill(); x.fillStyle = fg; x.textBaseline = 'middle'; x.fillText(text, X + padX, Y + H / 2 + 1); x.textBaseline = 'alphabetic'; return W;
}
function drawCard(cv, im, v, o) {
  const w = 1080, h = Math.round(w / o.ratio), x = cv.getContext('2d'), pad = 60, barH = 108;
  cv.width = w; cv.height = h;
  const ph = Math.round(h * (o.ratio >= .7 ? .5 : .44)), top = ph - 52, bottom = h - barH, tall = o.ratio < .7;
  x.fillStyle = '#f1f4f1'; x.fillRect(0, 0, w, h);
  x.save(); x.beginPath(); x.rect(0, 0, w, ph); x.clip();
  if (o.full) { x.fillStyle = '#0c1a13'; x.fillRect(0, 0, w, ph); }
  const s = (o.full ? Math.min : Math.max)(w / im.width, ph / im.height), dw = im.width * s, dh = im.height * s;
  x.drawImage(im, (w - dw) / 2, o.full ? (ph - dh) / 2 : Math.min(0, (ph - dh) * .45), dw, dh);
  const g = x.createLinearGradient(0, 0, 0, 170); g.addColorStop(0, 'rgba(0,0,0,.42)'); g.addColorStop(1, 'rgba(0,0,0,0)'); x.fillStyle = g; x.fillRect(0, 0, w, 170);
  x.restore();
  pill(x, v.companyName || '', 36, 36, 'rgba(11,61,42,.9)', '#fff');
  const showSp = o.special && has(v.special);
  if (showSp) { x.font = `800 30px ${FONT}`; const tw = x.measureText('特惠').width + 56; pill(x, '特惠', w - 36 - tw, 36, '#d4342c', '#fff', 30, 28, 56); }
  pill(x, v.status || '在庫', pad, top - 76, '#0b7a4e', '#fff');
  x.save(); x.shadowColor = 'rgba(0,0,0,.2)'; x.shadowBlur = 36; x.shadowOffsetY = -6; x.fillStyle = '#fff';
  x.beginPath(); x.moveTo(0, bottom); x.lineTo(0, top + 50); x.arcTo(0, top, 50, top, 50); x.lineTo(w - 50, top); x.arcTo(w, top, w, top + 50, 50); x.lineTo(w, bottom); x.closePath(); x.fill(); x.restore();
  const tPx = tall ? 74 : 64; x.font = `800 ${tPx}px ${FONT}`; x.fillStyle = '#14221b';
  let y = top + 40 + tPx; wrapText(x, vehicleName(v), w - pad * 2, 2).forEach(l => { x.fillText(l, pad, y); y += tPx * 1.18; }); y -= tPx * .5;
  let cx = pad; [has(v.mileage) ? miles(v.mileage) : '', has(v.cc) ? v.cc + ' cc' : '', v.color || '', v.location || ''].filter(Boolean).forEach(t => { x.font = `700 28px ${FONT}`; if (cx + x.measureText(t).width + 44 > w - pad) return; cx += pill(x, t, cx, y, '#e6f2eb', '#0b5a39') + 12; });
  y += 52 + 30; const roomEnd = bottom - 230;
  if (has(v.equipment) && o.ratio < .9) { x.font = `400 31px ${FONT}`; x.fillStyle = '#52645b'; wrapText(x, v.equipment, w - pad * 2, tall ? 5 : 2).forEach(l => { if (y + 44 <= roomEnd) { x.fillText(l, pad, y + 30); y += 46; } }); }
  const by = bottom - 50;
  if (has(v.price) || has(v.special)) {
    const val = showSp ? v.special : (has(v.price) ? v.price : v.special), col = showSp ? '#d4342c' : '#0b5a39';
    x.font = `700 30px ${FONT}`; x.fillStyle = showSp ? '#d4342c' : '#687870'; x.fillText(showSp ? '特惠價' : '開價', pad, by - 108);
    if (showSp && has(v.price)) { const lw = x.measureText('特惠價').width; x.font = `500 30px ${FONT}`; x.fillStyle = '#8a988f'; const t = '原價 ' + fmt(v.price) + ' 萬', tx = pad + lw + 22; x.fillText(t, tx, by - 108); x.fillRect(tx, by - 118, x.measureText(t).width, 2); }
    let px = 124; do { x.font = `800 ${px}px ${FONT}`; px -= 4; } while (x.measureText(fmt(val)).width > w - pad * 2 - 90 && px > 60);
    x.fillStyle = col; x.fillText(fmt(val), pad, by); const nw = x.measureText(fmt(val)).width; x.font = `800 52px ${FONT}`; x.fillText('萬', pad + nw + 10, by);
  } else { x.font = `800 80px ${FONT}`; x.fillStyle = '#0b5a39'; x.fillText('價格電議', pad, by); }
  x.fillStyle = '#0b3d2a'; x.fillRect(0, bottom, w, barH); x.fillStyle = '#3fd08d'; x.fillRect(0, bottom, w, 6);
  x.textBaseline = 'middle'; x.fillStyle = '#fff'; x.font = `700 36px ${FONT}`;
  x.fillText(wrapText(x, o.contact || '歡迎預約賞車', w * .6, 1)[0] || '', pad, bottom + barH / 2 + 3);
  x.textAlign = 'right'; x.font = `500 27px ${FONT}`; x.fillStyle = 'rgba(255,255,255,.72)'; x.fillText(wrapText(x, v.companyName || '', w * .32, 1)[0] || '', w - pad, bottom + barH / 2 + 3); x.textAlign = 'left'; x.textBaseline = 'alphabetic';
}
/** 封面載入到 canvas：優先 CDN（需 CORS），失敗改由後端取檔，確保一定能輸出 JPG */
async function loadCardImage(owner, vid, p) {
  const load = src => new Promise((res, rej) => { const im = new Image(); im.crossOrigin = 'anonymous'; im.referrerPolicy = 'no-referrer'; im.onload = () => res(im); im.onerror = () => rej(Error('img')); im.src = src; });
  try {
    const im = await load(gimg(p.fid, 'w1600'));
    const t = document.createElement('canvas'); t.width = t.height = 1; t.getContext('2d').drawImage(im, 0, 0, 1, 1); t.toDataURL(); return im;
  } catch (e) { /* 改走後端 */ }
  const f = await api('file', { owner, id: vid, data: { photo: p.id, original: true } });
  return load(URL.createObjectURL(b64blob(f)));
}
async function viewShare(owner, id) {
  const n = begin(loadingHtml('行銷圖卡'));
  const d = detailCache.get(detailKey(owner, id)) || await api('detail', { owner, id }); if (stale(n)) return;
  const v = d.vehicle, photos = d.photos.filter(p => p.kind === 'photo'), cover = photos.find(p => p.slot === '封面') || photos[0];
  if (!cover) throw Error('這台車還沒有照片，無法製作圖卡');
  const im = await loadCardImage(owner, id, cover); await document.fonts?.ready; if (stale(n)) return;
  const o = { ratio: 1, contact: ls.get('contact') || '', special: has(v.special), full: false };
  app.innerHTML = `<div class="row"><button id="back">‹ 返回車輛</button></div><h1>行銷圖卡</h1><canvas id="marketing"></canvas>
<div class="panel"><label>圖卡比例<div class="seg" id="ratioSeg"><button data-r="1" class="on">1:1</button><button data-r=".8">4:5</button><button data-r=".5625">9:16</button></div></label>
<label style="margin-top:10px">業務聯絡方式（選填）<input id="contact" maxlength="60" placeholder="姓名／電話／LINE" value="${esc(o.contact)}"></label>
${has(v.special) ? '<label class="check"><input type="checkbox" id="showSpecial" checked>顯示特惠價</label>' : ''}<label class="check"><input type="checkbox" id="fitFull">完整顯示照片（不裁切）</label></div>
<button id="shareCard" class="primary full">分享給客戶</button><button id="saveCard" class="full">儲存圖卡 JPG</button>
<p class="small">客戶不需要加入官方帳號或擁有系統權限，就能收到你傳送的圖片。圖卡只含封面、車型、里程與開價；傳送後無法撤回。</p>`;
  const cv = $('marketing'), draw = () => drawCard(cv, im, v, o), name = vehicleName(v) + '.jpg';
  app.querySelectorAll('#ratioSeg button').forEach(b => b.onclick = () => { o.ratio = Number(b.dataset.r); app.querySelectorAll('#ratioSeg button').forEach(z => z.classList.toggle('on', z === b)); draw(); });
  $('contact').oninput = e => { o.contact = e.target.value; ls.set('contact', o.contact); draw(); };
  $('fitFull').onchange = e => { o.full = e.target.checked; draw(); };
  if ($('showSpecial')) $('showSpecial').onchange = e => { o.special = e.target.checked; draw(); };
  draw(); bind('back', () => back());
  bind('saveCard', async () => saveBlobs([{ blob: await canvasBlob(cv, .92), name }]));
  bind('shareCard', async () => {
    const blob = await canvasBlob(cv, .92), f = new File([blob], name, { type: 'image/jpeg' });
    if (navigator.canShare?.({ files: [f] })) { try { await navigator.share({ files: [f] }); } catch (e) { if (e.name !== 'AbortError') throw e; } }
    else { saveBlobs([{ blob, name }]); msg('這個瀏覽器不能直接分享檔案，請儲存後再傳給客戶', 'sticky'); }
  });
}
