'use strict';
/* 邀請加入、車行管理（員工／合作車行／資料）、我的帳號、平台管理 */
const inviteLink = code => 'https://liff.line.me/' + C.LIFF_ID + '?invite=' + encodeURIComponent(code);
const memberName = m => m.alias || m.lineName || '未命名';
const copyText = async (t, input) => { try { await navigator.clipboard.writeText(t); msg('已複製', 'ok'); } catch (e) { if (input) input.select(); msg('請長按選取後複製'); } };
const canShareLine = () => { try { return liff.isApiAvailable('shareTargetPicker'); } catch (e) { return false; } };

function openInvitePanel({ code, alias, role, company }) {
  const link = inviteLink(code);
  const text = `${alias ? alias + '，' : ''}邀請你加入「${company}」車源助手${role === 'owner' ? '（負責人）' : '（' + ROLE_NAME[role] + '）'}。\n${OA_URL ? `\n① 先加入官方帳號好友（之後從聊天室下方選單就能開啟系統）：\n${OA_URL}\n\n② 再點這個連結、用 LINE 登入就會自動加入：\n` : '\n點開連結、用 LINE 登入就會自動加入：\n'}${link}`;
  const close = openPanel(`<h2>邀請連結已建立</h2><div class="tip">${alias ? `給：<b>${esc(alias)}</b>，` : ''}身分：${ROLE_NAME[role]}。對方用 LINE 點開連結即可自動加入，並可自己設定別名。7 天內有效，只能一個人使用。</div><textarea id="invText" rows="5" readonly style="margin:12px 0">${esc(text)}</textarea><div class="row"><button id="iCopy" class="primary spacer">複製邀請訊息</button>${canShareLine() ? '<button id="iLine" class="spacer">傳給 LINE 好友</button>' : ''}</div><button id="iClose" class="full">關閉</button>`);
  $('iCopy').onclick = () => copyText(text, $('invText'));
  if ($('iLine')) $('iLine').onclick = () => run(() => liff.shareTargetPicker([{ type: 'text', text }]));
  $('iClose').onclick = close;
}

const openOa = () => { try { liff.openWindow({ url: OA_URL, external: false }); } catch (e) { location.href = OA_URL; } };
/* ───────── 合作車行邀請 ───────── */
const partnerLink = code => 'https://liff.line.me/' + C.LIFF_ID + '?partner=' + encodeURIComponent(code);
const partnerText = (code, company) => `「${company}」邀請你的車行建立車源合作。\n請由貴車行負責人點開連結並按「確認」：\n${partnerLink(code)}`;
function openPartnerPanel(code, company) {
  const text = partnerText(code, company);
  const close = openPanel(`<h2>合作邀請連結已建立</h2><div class="tip">把連結傳給對方車行的負責人，對方點開並按「確認」即建立合作。7 天內有效，只能使用一次。</div><textarea id="invText" rows="4" readonly style="margin:10px 0">${esc(text)}</textarea><button id="iCopy" class="primary full">複製訊息</button>${liff.isApiAvailable && liff.isApiAvailable('shareTargetPicker') ? '<button id="iLine" class="full">用 LINE 傳送</button>' : ''}<button id="iClose" class="full">完成</button>`);
  $('iCopy').onclick = () => copyText(text, $('invText'));
  if ($('iLine')) $('iLine').onclick = () => run(() => liff.shareTargetPicker([{ type: 'text', text }]));
  $('iClose').onclick = close;
}
async function viewPartnerJoin(code) {
  const n = begin(loadingHtml('合作邀請'));
  const mine = S.me.memberships.filter(x => ['owner', 'admin'].includes(x.role));
  let info; try { info = await api('partnerInfo', { data: { code } }); } catch (e) { if (stale(n)) return; app.innerHTML = `<h1>無法確認合作</h1><div class="panel"><p>${esc(e.message)}</p></div><button id="home" class="primary full">回到首頁</button>`; return bind('home', () => go(S.ws ? 'list' : 'me', true)); }
  if (stale(n)) return;
  if (!mine.length) { app.innerHTML = '<h1>無法確認合作</h1><div class="panel"><p>只有車行負責人可以確認合作邀請。請用車行負責人的 LINE 帳號開啟這個連結。</p></div><button id="home" class="primary full">回到首頁</button>'; return bind('home', () => go(S.ws ? 'list' : 'me', true)); }
  const opts = mine.filter(x => x.id !== info.from);
  app.innerHTML = `<h1>車行合作邀請</h1><div class="panel join"><div class="small">邀請你的車行合作的是</div><div class="jname">${esc(info.company)}</div>
<p class="small">確認後，雙方會互相看到「已發布且允許共享」的車源（只能查看）。</p>
${opts.length > 1 ? `<label>用哪一間車行確認？<select id="pc">${opts.map(x => `<option value="${esc(x.id)}" ${x.id === S.ws ? 'selected' : ''}>${esc(x.name)}</option>`).join('')}</select></label>` : opts.length ? `<p>你的車行：<b>${esc(opts[0].name)}</b></p>` : '<p class="small">你的帳號只屬於發出邀請的車行，無法與自己合作。</p>'}</div>
${opts.length ? '<button id="ok" class="primary full">確認建立合作</button>' : ''}<button id="home" class="full">暫不處理</button>`;
  bind('home', () => go(S.ws ? 'list' : 'me', true));
  bind('ok', guard(async () => {
    const c = $('pc') ? $('pc').value : opts[0].id;
    const r = await api('partnerAccept', { company: c, data: { code } });
    S.all = []; S.allAt = 0; detailCache.clear(); go('list', true); msg(`已與「${r.name}」建立合作`, 'ok');
  }));
}
/* ───────── 點邀請連結加入 ───────── */
async function viewJoin(code) {
  const n = begin(loadingHtml('加入車行'));
  const done = html => { app.innerHTML = html; bind('home', () => go(S.ws ? 'list' : 'me', true)); };
  let info;
  try { info = await api('inviteInfo', { data: { code } }); }
  catch (e) { if (stale(n)) return; return done(`<h1>無法加入</h1><div class="panel"><p>${esc(e.message)}</p><p class="small">請向車行負責人索取新的邀請連結。</p></div><button id="home" class="primary full">${S.ws ? '回到車源總表' : '前往我的帳號'}</button>`); }
  if (stale(n)) return;
  if (info.already) return done(`<h1>你已經是成員</h1><div class="panel"><p>你已經加入「${esc(info.company)}」，不需要再使用這個連結。</p></div><button id="home" class="primary full">回到車源總表</button>`);
  app.innerHTML = `<h1>加入車行</h1><div class="panel join"><div class="small">你被邀請加入</div><div class="jname">${esc(info.company)}</div><span class="badge r-${info.role}">${ROLE_NAME[info.role]}</span><label style="margin-top:16px">你的別名（同事看到的名字）<input id="alias" maxlength="20" value="${esc(info.suggest)}" placeholder="例：小王"></label><p class="small">用 LINE 登入的身分會自動綁定，之後可以隨時在「我的」修改別名。</p></div><button id="accept" class="primary full">加入車行</button>`;
  if (OA_URL) { const box = document.createElement('div'); box.className = 'panel'; box.innerHTML = '<b>第一步：加入官方帳號好友</b><p class="small">加入後，之後直接從聊天室下方選單就能開啟車源助手。</p><button id="addOa" class="full">加入官方帳號好友</button>'; $('accept').before(box); $('addOa').onclick = () => openOa(); }
  bind('accept', guard(async () => {
    const alias = $('alias').value.trim(); if (!alias) throw Error('請輸入別名');
    const r = await api('acceptInvite', { data: { code, alias } });
    S.me = await api('whoami'); ls.set('me', S.me); applyIdentity(r.company); S.all = []; S.allAt = 0;
    go('list', true); msg(`已加入「${r.name}」`, 'ok');
  }));
}

/* ───────── 車行管理（僅負責人） ───────── */
const mf = { tab: 'staff', q: '', role: 'all', open: '' };
async function viewManage() {
  if (!canEdit()) throw Error('只有車行負責人可以使用車行管理');
  const n = begin(loadingHtml('車行管理'));
  const [ms0, inv0, ps] = await Promise.all([api('members'), api('inviteList'), api('partnerList')]);
  if (stale(n)) return;
  let ms = ms0, inv = inv0;
  const co = S.me.memberships.find(x => x.id === S.ws)?.name || '';
  app.innerHTML = `<h1>車行管理</h1><div class="sub" style="margin:-6px 0 10px">${esc(co)}</div>
<div class="seg" id="tabs">${[['staff', '員工'], ['partner', '合作車行']].map(([k, t]) => `<button data-tab="${k}" class="${mf.tab === k ? 'on' : ''}">${t}</button>`).join('')}</div><div id="tabBody"></div>`;
  app.querySelectorAll('[data-tab]').forEach(b => b.onclick = () => { mf.tab = b.dataset.tab; app.querySelectorAll('[data-tab]').forEach(x => x.classList.toggle('on', x === b)); draw(); });
  const reload = async () => { [ms, inv] = await Promise.all([api('members'), api('inviteList')]); if (mf.tab === 'staff') drawStaffLists(); };
  const act = (fn, ok) => run(guard(async () => { await fn(); await reload(); if (ok) msg(ok, 'ok'); }));

  function draw() { if (mf.tab === 'staff') drawStaff(); else drawPartner(); }

  function drawStaff() {
    $('tabBody').innerHTML = `<div class="panel"><h2>邀請同事加入</h2><div class="small">選擇身分，產生連結傳給對方。對方用 LINE 點開就自動加入。</div>
<div class="seg two" id="invRole" style="margin:10px 0"><button data-role="viewer" class="on">一般業務</button><button data-role="admin">負責人</button></div>
<label>預先備註對方稱呼（選填）<input id="invAlias" maxlength="20" placeholder="例：小王（對方加入時可自己改）"></label><button id="invite" class="primary full">產生邀請連結</button>
<div id="invList"></div></div>
<div class="stats4" id="mStats"></div>
<div class="searchbar" style="margin:10px 0 6px"><div class="search">${ICON.search}<input id="mq" type="search" placeholder="搜尋別名、LINE 名稱" value="${esc(mf.q)}"></div></div>
<div class="chips" id="mChips" style="padding-top:2px"></div><div class="members" id="mList"></div>`;
    $('invRole').onclick = e => { const b = e.target.closest('button'); if (b) { $('invRole').querySelectorAll('button').forEach(x => x.classList.toggle('on', x === b)); } };
    bind('invite', guard(async () => {
      const role = $('invRole').querySelector('.on').dataset.role, alias = $('invAlias').value.trim();
      const x = await api('invite', { data: { role, alias } }); await reload(); $('invAlias').value = '';
      openInvitePanel({ code: x.code, alias, role, company: co });
    }));
    $('mq').oninput = e => { mf.q = e.target.value; drawMembers(); };
    drawStaffLists();
  }
  function drawStaffLists() { drawInvites(); drawStats(); drawChips(); drawMembers(); }
  function drawInvites() {
    const el = $('invList'); if (!el) return;
    const left = t => Math.max(1, Math.ceil((t - Date.now()) / 86400000));
    el.innerHTML = inv.length ? `<h2 style="font-size:14px;margin-top:14px">等待加入（${inv.length}）</h2>${inv.map((x, i) => `<div class="row pend"><div class="spacer"><b>${esc(x.alias || '未命名')}</b> <span class="badge r-${x.role}">${ROLE_NAME[x.role]}</span><div class="small">還有 ${left(x.expires)} 天到期</div></div><button data-ishare="${i}">分享</button><button data-irevoke="${i}" class="danger">撤銷</button></div>`).join('')}` : '';
    el.querySelectorAll('[data-ishare]').forEach(b => b.onclick = () => { const x = inv[+b.dataset.ishare]; openInvitePanel({ code: x.code, alias: x.alias, role: x.role, company: co }); });
    el.querySelectorAll('[data-irevoke]').forEach(b => b.onclick = () => { const x = inv[+b.dataset.irevoke]; if (confirm(`撤銷「${x.alias || '未命名'}」的邀請？對方將無法再用這個連結加入。`)) act(() => api('revokeInvite', { data: { code: x.code } }), '已撤銷邀請'); });
  }
  const cnt = r => ms.filter(m => m.role === r && m.enabled).length;
  function drawStats() {
    const el = $('mStats'); if (!el) return;
    el.innerHTML = [['負責人', cnt('owner') + cnt('admin')], ['一般業務', cnt('viewer')], ['已停用', ms.filter(m => !m.enabled).length]].map(([t, v]) => `<div><b>${v}</b><span>${t}</span></div>`).join('');
  }
  function drawChips() {
    const el = $('mChips'); if (!el) return;
    const n = { all: ms.length, owner: ms.filter(m => m.role !== 'viewer').length, viewer: ms.filter(m => m.role === 'viewer').length, off: ms.filter(m => !m.enabled).length };
    el.innerHTML = [['all', '全部'], ['owner', '負責人'], ['viewer', '一般業務'], ['off', '已停用']].map(([k, t]) => `<button class="chip ${mf.role === k ? 'on' : ''}" data-r="${k}">${t} ${n[k]}</button>`).join('');
    el.querySelectorAll('[data-r]').forEach(b => b.onclick = () => { mf.role = b.dataset.r; drawChips(); drawMembers(); });
  }
  function drawMembers() {
    const el = $('mList'); if (!el) return; const q = mf.q.trim().toLowerCase(), rank = { owner: 0, admin: 1, viewer: 2 };
    const list = ms.filter(m => (mf.role === 'all' || (mf.role === 'off' ? !m.enabled : m.role === mf.role)) && (!q || [m.alias, m.lineName, m.uid].join(' ').toLowerCase().includes(q)))
      .sort((a, b) => (b.enabled - a.enabled) || rank[a.role] - rank[b.role] || memberName(a).localeCompare(memberName(b), 'zh-TW'));
    el.innerHTML = list.map(m => {
      const open = mf.open === m.uid, me = m.uid === S.me.uid;
      return `<div class="member ${m.enabled ? '' : 'off'}"><button class="mhead" data-open="${esc(m.uid)}"><span class="avatar r-${m.role}">${esc([...memberName(m)][0])}</span><span class="mtext"><b>${esc(memberName(m))}${me ? '（你）' : ''}</b><span class="small">${m.alias && m.lineName ? 'LINE：' + esc(m.lineName) + '・' : ''}ID …${esc(String(m.uid).slice(-6))}</span></span><span class="badge r-${m.role}">${ROLE_NAME[m.role]}</span>${m.enabled ? '' : '<span class="badge off">已停用</span>'}</button>
${open ? `<div class="medit"><label>別名<span class="row" style="flex-wrap:nowrap"><input data-alias="${esc(m.uid)}" maxlength="20" value="${esc(m.alias)}" placeholder="例：小王"><button data-savealias="${esc(m.uid)}" class="primary">儲存</button></span></label>${m.role === 'owner' ? '<p class="small">原始負責人帳號不能變更權限、停權或移除。</p>' : `<div class="row" style="margin-top:12px">${m.role === 'viewer' ? `<button data-role="admin" data-u="${esc(m.uid)}" class="spacer">升級為負責人</button>` : `<button data-role="viewer" data-u="${esc(m.uid)}" class="spacer">降級為一般業務</button>`}${m.enabled ? `<button data-en="0" data-u="${esc(m.uid)}" class="spacer">停權</button>` : `<button data-en="1" data-u="${esc(m.uid)}" class="spacer primary">恢復使用</button>`}</div><button data-del="${esc(m.uid)}" class="danger full">移除員工</button>`}</div>` : ''}</div>`;
    }).join('') || '<div class="empty">沒有符合的成員</div>';
    el.querySelectorAll('[data-open]').forEach(b => b.onclick = () => { mf.open = mf.open === b.dataset.open ? '' : b.dataset.open; drawMembers(); });
    el.querySelectorAll('[data-savealias]').forEach(b => b.onclick = () => { const u = b.dataset.savealias, a = el.querySelector(`[data-alias="${u}"]`).value.trim(); if (!a) return msg('別名不可空白', 'err'); act(() => api('setMember', { data: { uid: u, alias: a } }), '別名已更新'); });
    el.querySelectorAll('[data-role]').forEach(b => b.onclick = () => { const m = ms.find(x => x.uid === b.dataset.u); if (confirm(`確定${b.dataset.role === 'admin' ? '升級' : '降級'}「${memberName(m)}」為${ROLE_NAME[b.dataset.role]}？${b.dataset.role === 'admin' ? '\n負責人可以邀請員工、建立與編輯車輛。' : ''}`)) act(() => api('setMember', { data: { uid: m.uid, role: b.dataset.role } }), '權限已更新'); });
    el.querySelectorAll('[data-en]').forEach(b => b.onclick = () => { const m = ms.find(x => x.uid === b.dataset.u), on = b.dataset.en === '1'; if (on || confirm(`停權後「${memberName(m)}」將立刻無法查看車源，可隨時恢復。確定停權？`)) act(() => api('setMember', { data: { uid: m.uid, enabled: on } }), on ? '已恢復使用' : '已停權'); });
    el.querySelectorAll('[data-del]').forEach(b => b.onclick = () => { const m = ms.find(x => x.uid === b.dataset.del); if (confirm(`確定移除「${memberName(m)}」？\n對方將無法再查看此車行車源，需重新邀請才能加入。`)) { mf.open = ''; act(() => api('removeMember', { data: { uid: m.uid } }), '已移除員工'); } });
  }

  function drawPartner() {
    const d = new Date(); void d;
    $('tabBody').innerHTML = `<p class="small">合作車行之間會互相看到「已發布且允許共享」的車源，只能查看、不能修改對方資料，合作不會傳遞給第三方。<br>做法：你產生合作邀請連結傳給對方車行的負責人，對方點開後按「確認」就會建立合作。</p>
<button id="pInvite" class="primary full">產生合作邀請連結</button>
<h2 style="margin-top:18px">合作中的車行</h2>${ps.partners.map((c, i) => `<div class="panel row"><div class="spacer"><strong>${esc(c.name)}</strong><div class="small">合作中</div></div><button data-pend="${i}" class="danger">解除</button></div>`).join('') || '<div class="empty">目前沒有合作車行</div>'}
${ps.codes.length ? `<h2 style="margin-top:18px">尚未使用的邀請連結</h2>${ps.codes.map((c, i) => `<div class="panel row"><div class="spacer small">${new Date(c.expires).toLocaleDateString('zh-TW')} 前有效</div><button data-pcopy="${i}">複製</button><button data-prev="${i}" class="danger">撤銷</button></div>`).join('')}` : ''}`;
    $('pInvite').onclick = () => run(guard(async () => { const r = await api('partnerInvite'); openPartnerPanel(r.code, r.company); await viewManage(); mf.tab = 'partner'; }));
    $('tabBody').querySelectorAll('[data-pend]').forEach(e => e.onclick = () => run(guard(async () => {
      const c = ps.partners[+e.dataset.pend]; if (!confirm(`確定解除與「${c.name}」的合作？雙方將看不到彼此的車源。`)) return;
      await api('partnerEnd', { data: { other: c.id } }); await viewManage(); msg('已解除合作', 'ok');
    })));
    $('tabBody').querySelectorAll('[data-pcopy]').forEach(e => e.onclick = () => copyText(partnerText(ps.codes[+e.dataset.pcopy].code, co)));
    $('tabBody').querySelectorAll('[data-prev]').forEach(e => e.onclick = () => run(guard(async () => { if (!confirm('撤銷這個邀請連結？')) return; await api('revokeInvite', { data: { code: ps.codes[+e.dataset.prev].code } }); await viewManage(); msg('已撤銷', 'ok'); })));
  }
  draw();
}

/* ───────── 我的帳號 ───────── */
function viewMe() {
  begin(); const m = S.me.memberships.find(x => x.id === S.ws);
  app.innerHTML = `<h1>我的帳號</h1><div class="panel"><div class="row" style="flex-wrap:nowrap"><span class="avatar big r-${m?.role || 'viewer'}">${esc([...(m?.alias || S.me.name || '我')][0])}</span><div class="spacer"><b>${esc(m?.alias || S.me.name || 'LINE 使用者')}</b><div class="small">LINE：${esc(S.me.name || '—')}${m ? '・' + ROLE_NAME[m.role] + '・' + esc(m.name) : ''}</div></div></div>
${m ? `<label style="margin-top:14px">我的別名（同事看到的名字）<span class="row" style="flex-wrap:nowrap"><input id="myAlias" maxlength="20" value="${esc(m.alias)}"><button id="saveAlias" class="primary">儲存</button></span></label>` : '<p class="muted">尚未加入任何車行。請向負責人索取邀請連結，用 LINE 點開即可加入。</p>'}</div>
${S.me.memberships.length > 1 ? `<div class="panel"><h2>我的車行</h2>${S.me.memberships.map(x => `<div class="row pend"><div class="spacer"><b>${esc(x.name)}</b><div class="small">${ROLE_NAME[x.role]}・${esc(x.alias)}</div></div>${x.id === S.ws ? '<span class="badge r-admin">目前</span>' : `<button data-ws="${esc(x.id)}">切換</button>`}</div>`).join('')}</div>` : ''}
${S.me.platform ? '<button id="toPlatform" class="full">平台管理</button>' : ''}
${OA_URL ? '<div class="panel"><h2>官方帳號</h2><p class="small" id="oaState">加入官方帳號好友後，聊天室下方選單就是系統入口。</p><button id="addOa" class="full">加入／開啟官方帳號</button></div>' : ''}
<div class="panel"><h2>系統識別碼</h2><p class="small">LINE User ID 只用於系統識別，不會顯示給其他同事。</p><input id="myId" readonly value="${esc(S.me.uid)}"><button id="copyId" class="full">複製 ID</button></div>
<div class="panel"><label class="check"><input type="checkbox" id="strict" ${S.strict ? 'checked' : ''}>原圖下載一律走原始檔案（較慢，保留完整原檔資訊）</label></div>
<button id="refresh" class="full">重新載入資料</button><button id="logout" class="full">登出</button><p class="small" style="text-align:center;margin-top:16px">車源助手 ${APP_VERSION}</p>`;
  if ($('addOa')) { $('addOa').onclick = () => openOa(); try { liff.getFriendship().then(r => { if ($('oaState')) $('oaState').textContent = r.friendFlag ? '✓ 已加入官方帳號好友' : '尚未加入好友，加入後聊天室下方選單就是系統入口。'; }).catch(() => { }); } catch (e) { } }
  bind('saveAlias', guard(async () => { const a = $('myAlias').value.trim(); if (!a) throw Error('別名不可空白'); await api('setMyAlias', { data: { alias: a } }); m.alias = a; ls.set('me', S.me); applyIdentity(S.ws); msg('別名已更新', 'ok'); viewMe(); }));
  app.querySelectorAll('[data-ws]').forEach(b => b.onclick = () => { S.ws = b.dataset.ws; ls.set('ws', S.ws); S.all = []; S.allAt = 0; applyIdentity(S.ws); go('list'); });
  bind('toPlatform', () => go('platform')); bind('copyId', () => copyText(S.me.uid, $('myId')));
  $('strict').onchange = e => { S.strict = e.target.checked; ls.set('strict', S.strict); };
  bind('refresh', async () => { S.all = []; S.allAt = 0; detailCache.clear(); ls.clear(); S.me = await api('whoami'); applyIdentity(S.ws); go('list'); msg('已重新載入', 'ok'); });
  bind('logout', () => { ls.clear(); liff.logout(); location.href = location.pathname; });
}

/* ───────── 平台管理（與車行權限分開） ───────── */
async function viewPlatform() {
  if (!S.me.platform) throw Error('沒有平台管理權限');
  const n = begin(loadingHtml('平台管理')); const cs = await api('platformList'); if (stale(n)) return;
  app.innerHTML = `<h1>平台管理</h1><p class="small">這裡是後台，只有平台管理員（你）看得到：建立／停用車行、批次匯入。需要時可按「進入車行」查看該車行。</p>
<div class="panel"><h2>建立車行</h2><label>車行名稱<input id="companyName" maxlength="60" placeholder="例：宏達車行"></label><button id="create" class="primary full">建立車行並產生負責人邀請連結</button><p class="small">系統會自動建立該車行專屬的試算表與雲端資料夾。負責人用 LINE 點開連結就會成為負責人。</p></div>
${cs.map((c, i) => `<div class="panel"><div class="row"><div class="spacer"><strong>${esc(c.name)}</strong><div class="small">${c.enabled ? '啟用中' : '已停用'}・${c.members} 位成員${c.owners ? '' : '・尚無負責人'}</div></div><button data-enter="${i}">進入車行</button><button data-toggle="${i}" class="${c.enabled ? 'danger' : 'primary'}">${c.enabled ? '停用' : '啟用'}</button></div>${c.owners ? '' : `<button data-inv="${i}" class="full">產生負責人邀請連結</button>`}<button data-sheet="${i}" class="full">開啟車行試算表（批次匯入）</button></div>`).join('')}
<div class="panel"><h2>批次匯入</h2><p class="small">在各車行試算表的「批次匯入」工作表貼資料後，系統每 5 分鐘自動匯入；也可以現在立刻執行。照片直接使用試算表上的連結，不會複製。</p><button id="impNow" class="primary full">立即匯入</button></div>`;
  bind('impNow', guard(async () => { msg('匯入中…', 'sticky'); const r = await api('platformImport'); msg(); S.allAt = 0; detailCache.clear(); msg(r.busy ? '已有匯入正在執行，請稍候再試' : `已處理 ${r.done} 列，失敗 ${r.failed} 列${r.remaining > 0 ? '，還有 ' + r.remaining + ' 列稍後自動接續' : ''}（結果請看試算表「匯入結果」欄）`, r.failed ? 'err' : 'ok'); }));
  app.querySelectorAll('[data-sheet]').forEach(b => b.onclick = () => { const u = cs[+b.dataset.sheet].sheet; try { liff.openWindow({ url: u, external: true }); } catch (e) { window.open(u, '_blank'); } });
  bind('create', guard(async () => {
    const name = $('companyName').value.trim(); if (!name) throw Error('請輸入車行名稱');
    msg('建立中（約 10 秒）…', 'sticky'); const r = await api('createCompany', { data: { name } }); msg();
    await viewPlatform(); openInvitePanel({ code: r.code, alias: '', role: 'owner', company: name });
  }));
  app.querySelectorAll('[data-toggle]').forEach(b => b.onclick = () => run(guard(async () => { const c = cs[+b.dataset.toggle]; if (!confirm(`確定${c.enabled ? '停用' : '啟用'}「${c.name}」？${c.enabled ? '\n停用後該車行所有成員都無法使用。' : ''}`)) return; await api('setCompany', { data: { company: c.id, enabled: !c.enabled } }); S.me = await api('whoami'); applyIdentity(S.ws); await viewPlatform(); })));
  app.querySelectorAll('[data-inv]').forEach(b => b.onclick = () => run(guard(async () => { const c = cs[+b.dataset.inv]; const r = await api('platformInvite', { data: { company: c.id } }); openInvitePanel({ code: r.code, alias: '', role: 'owner', company: c.name }); })));
  app.querySelectorAll('[data-enter]').forEach(b => b.onclick = () => run(async () => { const c = cs[+b.dataset.enter]; if (!S.me.memberships.some(x => x.id === c.id)) S.me.memberships.push({ id: c.id, name: c.name + '（後台檢視）', role: 'owner', alias: '', virtual: true }); S.all = []; S.allAt = 0; detailCache.clear(); applyIdentity(c.id); go('list', true); }));
}
