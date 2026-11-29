'use strict';
/* 車輛詳情：輪播、全螢幕看圖、多選下載、認證書、相簿連結、行銷圖卡入口 */
const detailCache = new Map();
const detailKey = (o, id) => S.ws + '|' + o + '|' + id;

async function viewDetail(owner, id) {
  const cached = detailCache.get(detailKey(owner, id));
  const n = begin(cached ? '' : '<div class="boot"><div class="spinner"></div><p>載入車輛…</p></div>');
  if (cached) renderDetail(owner, id, cached, n);
  const d = await api('detail', { owner, id });
  if (stale(n)) { detailCache.set(detailKey(owner, id), d); return; }
  const changed = !cached || JSON.stringify(d) !== JSON.stringify(cached);
  detailCache.set(detailKey(owner, id), d);
  if (changed) renderDetail(owner, id, d, n);
}

function renderDetail(o, id, d, n) {
  const v = d.vehicle, photos = d.photos.filter(p => p.kind === 'photo'), certs = d.photos.filter(p => p.kind === 'cert');
  const days = daysIn(v), stText = yes(v.published) ? v.status : '草稿';
  const albumOk = d.canDownload && photos.length && v.status !== '已售出';
  app.innerHTML = `<div class="row"><button id="back">‹ 返回</button><span class="spacer"></span>${d.canEdit ? '<button id="edit">編輯</button>' : ''}</div>
${photos.length ? `<div class="herowrap"><div class="carousel" id="car">${photos.map((p, i) => `<div class="slide"><img data-i="${i}" alt="${esc(p.slot || '照片')} ${i + 1}" ${i ? 'loading="lazy"' : ''}>${p.slot && p.slot !== '其他' ? `<span class="slot">${esc(p.slot)}</span>` : ''}</div>`).join('')}</div><span class="counter" id="cnt">1 / ${photos.length}</span></div>` : '<div class="nophoto">尚無照片</div>'}
<div class="vhead"><div class="line1"><span class="status ${esc(stText)}">${esc(stText)}</span>${v.company !== S.ws ? '<span class="tag">合作車行</span>' : ''}</div><h1>${esc(vehicleName(v))}</h1><div class="sub">${esc(v.companyName)} · 編碼 ${esc(v.id)}</div></div>
${priceHtml(v, 'bigprice')}
<div class="specs">${[['年份', v.year], ['里程', miles(v.mileage)], ['排氣量', has(v.cc) ? v.cc + ' cc' : ''], ['顏色', v.color], ['在庫位子', v.location], ['在庫天數', days === '' ? '' : days + ' 天']].map(([k, x]) => `<div><span class="small">${k}</span><b>${txt(x)}</b></div>`).join('')}</div>
<p class="small">購入 ${txt(v.purchase)}　成交 ${txt(v.sold)}</p>
<div class="panel"><h2>重點配備</h2><p class="pre">${txt(v.equipment)}</p><h2>備註</h2><p class="pre">${txt(v.notes)}</p>${v.panorama ? `<a class="btnlink" href="${esc(v.panorama)}" target="_blank" rel="noopener noreferrer">開啟 360° 全景</a>` : ''}</div>
${yes(v.published) && v.status !== '已售出' && photos.length ? '<button id="share" class="primary full">製作行銷圖卡</button>' : ''}
<div class="row" style="margin:22px 0 8px"><h2 class="spacer" style="margin:0">照片（${photos.length}）</h2>${d.canDownload && photos.length ? '<button id="selMode">選取</button><button id="dlAll" class="primary">下載全部</button>' : ''}</div>
${photos.length ? `<div class="gallery" id="gallery">${photos.map((p, i) => `<div class="tile" data-i="${i}"><img class="pic" alt="${esc(p.slot)} ${i + 1}">${p.slot && p.slot !== '其他' ? `<span class="slot sm">${esc(p.slot)}</span>` : ''}<span class="tick">${ICON.check}</span></div>`).join('')}</div>` : ''}
${!d.canDownload && photos.length ? '<p class="small">已售出車輛的原圖僅管理員可下載。</p>' : ''}
${albumOk ? '<button id="album" class="full">分享相簿連結（對方在雲端硬碟全選下載）</button>' : ''}
<h2>認證書</h2><div class="certlist">${certs.map((p, i) => `<button data-cert="${i}">${ICON.file}<span>${esc(p.name)}</span></button>`).join('') || '<p class="small">無可見認證書</p>'}</div>`;

  bind('back', () => back()); bind('edit', () => go('edit/' + id)); bind('share', () => go(`share/${o}/${id}`));

  /* 圖片：直接向 Google 圖片 CDN 取圖；輪播用 1280，縮圖牆用 480 */
  const fb = p => () => gasImage(o, id, p.id);
  app.querySelectorAll('.slide img').forEach(im => { const p = photos[+im.dataset.i]; setImg(im, p.fid, 'w1280', fb(p)); });
  app.querySelectorAll('.tile img').forEach((im, i) => { im.loading = 'lazy'; setImg(im, photos[i].fid, 'w360', fb(photos[i])); });
  const car = $('car');
  if (car) car.onscroll = () => { $('cnt').textContent = (Math.round(car.scrollLeft / car.clientWidth) + 1) + ' / ' + photos.length; };

  const dlItem = p => ({ id: p.id, fid: p.fid, name: p.name, bytes: p.bytes, owner: o, vid: id });

  /* ── 全螢幕看圖 ── */
  let cur = 0; const viewer = $('viewer');
  const closeViewer = () => { viewer.hidden = true; viewer.innerHTML = ''; document.body.classList.remove('lock'); };
  function showV(i) {
    cur = (i + photos.length) % photos.length; const p = photos[cur];
    if (viewer.hidden) {
      viewer.hidden = false; document.body.classList.add('lock');
      viewer.innerHTML = `<div class="bar"><button id="vClose">關閉</button><span class="spacer" id="vCnt" style="text-align:center"></span>${d.canDownload ? '<button id="vSave">存原圖</button>' : '<span style="width:72px"></span>'}</div><div class="stage"><img id="vImg" alt=""></div><div class="foot"><button id="vPrev">‹ 上一張</button><button id="vNext">下一張 ›</button></div>`;
      $('vClose').onclick = closeViewer; $('vPrev').onclick = () => showV(cur - 1); $('vNext').onclick = () => showV(cur + 1);
      if (d.canDownload) $('vSave').onclick = () => run(guard(() => downloadPhotos([dlItem(photos[cur])])));
      let sx = 0; const st = viewer.querySelector('.stage');
      st.ontouchstart = e => { sx = e.changedTouches[0].clientX; };
      st.ontouchend = e => { if ((window.visualViewport?.scale || 1) > 1.05) return; const dx = e.changedTouches[0].clientX - sx; if (Math.abs(dx) > 50) showV(cur + (dx < 0 ? 1 : -1)); };
      document.addEventListener('keydown', function k(e) { if (viewer.hidden) return document.removeEventListener('keydown', k); if (e.key === 'ArrowLeft') showV(cur - 1); if (e.key === 'ArrowRight') showV(cur + 1); if (e.key === 'Escape') closeViewer(); });
    }
    const im = $('vImg'); im.classList.remove('ready'); im.onload = () => im.classList.add('ready');
    im.src = gimg(p.fid, 'w2000'); im.onerror = () => { im.onerror = null; gasImage(o, id, p.id).then(u => { im.src = u; }); };
    $('vCnt').textContent = `${cur + 1} / ${photos.length}${p.slot && p.slot !== '其他' ? '　' + p.slot : ''}`;
  }
  app.querySelectorAll('.slide img').forEach(im => im.onclick = () => showV(+im.dataset.i));

  /* ── 多選 / 下載 ── */
  const sel = new Set(), bar = $('actbar'); let selecting = false;
  function drawBar() {
    if (!selecting) { bar.hidden = true; document.body.classList.remove('hasbar'); return; }
    bar.hidden = false; document.body.classList.add('hasbar');
    bar.innerHTML = `<div class="grow"><b>${sel.size ? `已選 ${sel.size} 張` : '點照片來選取'}</b><div class="small">${inClient() ? '一次最多 12 張' : '原圖直接下載'}</div></div><button data-a="all">${sel.size === photos.length ? '取消全選' : '全選'}</button>${inClient() ? '' : '<button data-a="zip">ZIP</button>'}<button data-a="save" class="primary">${inClient() ? '儲存' : '下載'}</button><button data-a="exit">完成</button>`;
  }
  const picked = () => photos.filter((p, i) => sel.has(i));
  function markTiles() { app.querySelectorAll('.tile').forEach((t, i) => t.classList.toggle('sel', sel.has(i))); }
  function setSelecting(on) { selecting = on; sel.clear(); markTiles(); $('gallery')?.classList.toggle('selecting', on); if ($('selMode')) $('selMode').textContent = on ? '取消' : '選取'; drawBar(); }
  if ($('selMode')) $('selMode').onclick = () => setSelecting(!selecting);
  bar.onclick = e => {
    const a = e.target.closest('button')?.dataset.a; if (!a) return;
    if (a === 'exit') return setSelecting(false);
    if (a === 'all') { if (sel.size === photos.length) sel.clear(); else photos.forEach((_, i) => sel.add(i)); markTiles(); return drawBar(); }
    run(guard(() => a === 'zip' ? zipPhotos(picked().map(dlItem), vehicleName(v)) : downloadPhotos(picked().map(dlItem))));
  };
  if ($('dlAll')) $('dlAll').onclick = () => run(guard(() => downloadPhotos(photos.map(dlItem))));
  if ($('gallery')) $('gallery').onclick = e => {
    const t = e.target.closest('.tile'); if (!t) return; const i = +t.dataset.i;
    if (!selecting) return showV(i);
    sel.has(i) ? sel.delete(i) : sel.add(i); markTiles(); drawBar();
  };

  /* ── 認證書（私有檔案，經後端驗證權限後提供） ── */
  app.querySelectorAll('[data-cert]').forEach(e => e.onclick = () => run(guard(async () => {
    const p = certs[+e.dataset.cert]; msg('取得認證書…', 'sticky');
    const f = await api('file', { owner: o, id, data: { photo: p.id, original: true } }); msg();
    saveBlobs([{ blob: b64blob(f), name: p.name }]);
  })));

  /* ── 相簿連結 ── */
  bind('album', guard(async () => {
    msg('建立相簿連結…', 'sticky'); const { url } = await api('album', { owner: o, id }); msg();
    let canLine = false; try { canLine = liff.isApiAvailable('shareTargetPicker'); } catch (e) { }
    const close = openPanel(`<h2>相簿連結</h2><div class="tip">拿到連結的人可查看並下載這台車的全部照片（在 Google 雲端硬碟開啟後可全選下載）。請只傳給需要的人。</div><input id="albumUrl" readonly value="${esc(url)}" style="margin:12px 0"><div class="row"><button id="aCopy" class="primary spacer">複製連結</button>${canLine ? '<button id="aLine" class="spacer">傳給 LINE 好友</button>' : ''}</div><div class="row" style="margin-top:8px"><button id="aOpen" class="spacer">開啟雲端硬碟</button><button id="aClose" class="spacer">關閉</button></div>`);
    $('aCopy').onclick = async () => { try { await navigator.clipboard.writeText(url); msg('已複製連結', 'ok'); } catch (e) { $('albumUrl').select(); msg('請長按複製連結'); } };
    if (canLine) $('aLine').onclick = () => liff.shareTargetPicker([{ type: 'text', text: `${vehicleName(v)} 照片相簿\n${url}` }]).catch(e => msg(e.message, 'err'));
    $('aOpen').onclick = () => { try { liff.openWindow({ url, external: true }); } catch (e) { window.open(url, '_blank'); } };
    $('aClose').onclick = close;
  }));
}
