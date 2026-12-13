{
'use strict';
/* ===== 설정 ===== */
const SB = 'https://ownarhjgryafrgoouirs.supabase.co';
const KEY = 'sb_publishable_MNcnBoOldNm0FN0r9G98aA_OB_gS87n';
const VAPID = 'BOJChuWXP34MZJ7N_FAy4rWqB3YRh-0rqpiBmRSz74KN-TDXvZ5YGswoWlnK5MPOz5rHnxngBpXepm1Jr_nHK-E';
const APP_URL = location.origin + location.pathname;

const $ = s => document.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const store = {
  get(k) { try { return JSON.parse(localStorage.getItem(k)) } catch (e) { return null } },
  set(k, v) { try { v == null ? localStorage.removeItem(k) : localStorage.setItem(k, JSON.stringify(v)) } catch (e) {} }
};
function toast(t) {
  const el = $('#toast'); el.textContent = t; el.classList.add('on');
  clearTimeout(toast.h); toast.h = setTimeout(() => el.classList.remove('on'), 2400);
}

const ERR = {
  bad_id: '아이디는 영문 소문자, 숫자, 밑줄(_)로 3~20자로 만들어 주세요.',
  bad_pw: '비밀번호는 4자 이상으로 정해 주세요.',
  bad_code: '쪽지 코드를 읽지 못했어요. 받은 메시지를 다시 붙여 넣어 주세요.',
  name_taken: '이 쪽지로는 이미 가입했어요. 아이디로 로그인해 주세요.',
  id_taken: '이미 누가 쓰는 아이디예요. 다른 아이디를 정해 주세요.',
  bad_login: '아이디나 비밀번호가 맞지 않아요.',
  no_angel: '비밀 친구가 아직 가입하지 않았어요.',
  too_long: '글이 너무 길어요. 조금 줄여 주세요.',
  empty: '내용을 적어 주세요.',
  slow_down: '잠깐만요, 조금 천천히 보내 주세요.',
  revealed: '이미 공개됐어요.',
  not_host: '방장만 할 수 있어요.',
  not_started: '방장이 마니또를 시작하면 열려요.',
  bad_room: '방 코드가 맞지 않아요. 방장에게 받은 6자리 숫자를 확인해 주세요.',
  bad_name: '목록에 없는 이름이에요.',
  bad_names: '이름을 3명 이상, 30자 이내로 적어 주세요.',
  dup_names: '같은 이름이 있어요. 구별되게 바꿔 주세요.',
  bad_host: '방장 이름을 목록에서 골라 주세요.',
  login: '다시 로그인해 주세요.',
  network: '인터넷 연결을 확인해 주세요.'
};
const errText = e => ERR[e && e.message] || ERR.network;

/* ===== 서버 ===== */
async function rpc(fn, args) {
  let r;
  try {
    r = await fetch(`${SB}/rest/v1/rpc/${fn}`, {
      method: 'POST', headers: { apikey: KEY, 'Content-Type': 'application/json' }, body: JSON.stringify(args || {})
    });
  } catch (e) { throw new Error('network'); }
  const t = await r.text();
  let d = null; try { d = t ? JSON.parse(t) : null } catch (e) {}
  if (!r.ok) {
    const m = (d && d.message) || 'network';
    if (m === 'login' && S.token) { signOut(true); }
    throw new Error(m);
  }
  return d;
}
function notify(item) {
  fetch(`${SB}/functions/v1/mn-notify`, {
    method: 'POST', headers: { apikey: KEY, 'Content-Type': 'application/json' },
    body: JSON.stringify({ token: S.token, item })
  }).catch(() => {});
}

/* ===== 쪽지 코드 (이전 쪽지함과 같은 방식) ===== */
const hex = b => Array.from(b, x => x.toString(16).padStart(2, '0')).join('');
const mix = i => (i * 37 + 11) & 255;
function encode(o) {
  const b = new TextEncoder().encode(JSON.stringify(o));
  const k = new Uint8Array(8); crypto.getRandomValues(k);
  return 'm' + hex(k) + hex(b.map((x, i) => x ^ k[i % 8] ^ mix(i)));
}
function decode(text) {
  try {
    const m = String(text).match(/m[0-9a-f]{40,}/i);
    if (!m) return null;
    let h = m[0].slice(1).toLowerCase();
    if (h.length % 2) h = h.slice(0, -1);
    const all = h.match(/../g).map(x => parseInt(x, 16));
    const k = all.slice(0, 8);
    const b = new Uint8Array(all.slice(8).map((x, i) => x ^ k[i % 8] ^ mix(i)));
    const o = JSON.parse(new TextDecoder().decode(b));
    return o && o.n && o.t ? o : null;
  } catch (e) { return null; }
}
const rnd = n => { const a = new Uint32Array(1); crypto.getRandomValues(a); return a[0] % n; };
function cycle(n) {
  const p = [...Array(n).keys()];
  for (let i = n - 1; i > 0; i--) { const j = rnd(i); [p[i], p[j]] = [p[j], p[i]]; }
  return p;
}

/* ===== 날짜 ===== */
function korDate(s) { const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(s || ''); return m ? (+m[2]) + '월 ' + (+m[3]) + '일' : ''; }
function dday(st) {
  const g = st.game; if (!g.reveal_date) return null;
  const a = Date.UTC(...g.today.split('-').map((x, i) => i === 1 ? x - 1 : +x));
  const b = Date.UTC(...g.reveal_date.split('-').map((x, i) => i === 1 ? x - 1 : +x));
  return Math.round((b - a) / 86400000);
}
function plusDays(d) {
  const t = new Date(); t.setDate(t.getDate() + d);
  return t.getFullYear() + '-' + String(t.getMonth() + 1).padStart(2, '0') + '-' + String(t.getDate()).padStart(2, '0');
}
const tFmt = s => new Date(s).toLocaleTimeString('ko-KR', { hour: 'numeric', minute: '2-digit' });
const dKey = s => { const d = new Date(s); return d.getFullYear() + '-' + d.getMonth() + '-' + d.getDate(); };
const dFmt = s => new Date(s).toLocaleDateString('ko-KR', { month: 'long', day: 'numeric', weekday: 'long' });
function ago(s) {
  if (!s) return '';
  const d = new Date(s), now = new Date();
  return dKey(s) === dKey(now) ? tFmt(s) : (d.getMonth() + 1) + '월 ' + d.getDate() + '일';
}

/* ===== 상태 ===== */
const S = {
  token: store.get('mn.token'),
  st: null, tab: 'home', chat: null, msgs: { group: [], out: [], in: [] }, last: { group: 0, out: 0, in: 0 },
  letters: null, letterSeg: 'in', peek: false, lastState: 0, busy: false
};
const isStandalone = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
const isIOS = () => /iP(hone|ad|od)/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const pushOK = () => 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
const isAndroid = () => /Android/i.test(navigator.userAgent);
const isKakao = () => /KAKAOTALK/i.test(navigator.userAgent);
const isMobile = () => isIOS() || isAndroid();

/* ===== 홈 화면에 추가 도우미 ===== */
let installEvt = null;
window.addEventListener('beforeinstallprompt', e => { e.preventDefault(); installEvt = e; document.querySelectorAll('[data-install]').forEach(b => b.hidden = false); });
window.addEventListener('appinstalled', () => { installEvt = null; toast('홈 화면에 마니또 앱을 추가했어요.'); });
/* 카톡 안에서 열면 사파리·크롬으로 자동으로 넘긴다 (카톡 안에서는 홈 화면 추가·알림이 안 됨) */
if (isKakao()) {
  let jumped = false; try { jumped = sessionStorage.getItem('mn.kakaoJump') === '1'; sessionStorage.setItem('mn.kakaoJump', '1'); } catch (e) {}
  if (!jumped) location.href = 'kakaotalk://web/openExternal?url=' + encodeURIComponent(location.href);
}
const ICON_SHARE = '<svg viewBox="0 0 24 24" style="width:20px;height:20px;vertical-align:-4px"><path d="M12 3v12M8 7l4-4 4 4"/><path d="M6 11v9h12v-9"/></svg>';
const ICON_MORE = '<svg viewBox="0 0 24 24" style="width:20px;height:20px;vertical-align:-4px"><circle cx="5" cy="12" r="1.3"/><circle cx="12" cy="12" r="1.3"/><circle cx="19" cy="12" r="1.3"/></svg>';
const ICON_DOTS = '<svg viewBox="0 0 24 24" style="width:20px;height:20px;vertical-align:-4px"><circle cx="12" cy="5" r="1.3"/><circle cx="12" cy="12" r="1.3"/><circle cx="12" cy="19" r="1.3"/></svg>';
function installCardHTML() {
  if (isStandalone() || !isMobile()) return '';
  if (isKakao()) return `<div class="warn"><b>카톡 안에서는 홈 화면 추가와 알림이 안 돼요.</b><br>${isIOS() ? '오른쪽 아래 공유 버튼' : '오른쪽 위 ' + ICON_DOTS + ' 버튼'}을 누르고 <b>다른 브라우저로 열기</b>(사파리·크롬)를 골라 주세요.</div>`;
  return `<div class="warn"><b>${isIOS() ? '아이폰은 먼저 홈 화면에 추가하세요.' : '홈 화면에 앱으로 추가해 두세요.'}</b><br>${isIOS() ? '홈 화면 앱에서 가입하면 다시 로그인할 필요가 없고, 카톡처럼 알림도 와요.' : '앱처럼 바로 열리고, 카톡처럼 알림도 와요.'}
    <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:10px">
      <button class="btn small" type="button" data-install ${installEvt ? '' : 'hidden'}>홈 화면에 앱 설치</button>
      <button class="btn small ghost" type="button" data-howto>추가하는 법 보기</button></div></div>`;
}
function bindInstall(root) {
  (root || document).querySelectorAll('[data-install]').forEach(b => b.onclick = doInstall);
  (root || document).querySelectorAll('[data-howto]').forEach(b => b.onclick = () => openInstallSheet());
}
async function doInstall() {
  if (!installEvt) { openInstallSheet(); return; }
  installEvt.prompt();
  try { await installEvt.userChoice; } catch (e) {}
  installEvt = null; document.querySelectorAll('[data-install]').forEach(b => b.hidden = true);
}
function openInstallSheet() {
  let body;
  if (isIOS()) {
    body = `<ol class="steps">
      <li>사파리 아래쪽의 <b>공유 버튼</b> ${ICON_SHARE} 을 눌러요. 공유 버튼이 안 보이면(iOS 26) 아래쪽 <b>${ICON_MORE} 버튼</b>을 먼저 누르면 <b>공유</b>가 나와요.</li>
      <li>목록을 아래로 내려 <b>홈 화면에 추가</b>를 눌러요. '웹 앱으로 열기'가 보이면 켠 그대로 두세요.</li>
      <li>오른쪽 위 <b>추가</b>를 누르면 홈 화면에 빨간 봉투 아이콘이 생겨요.</li>
      <li>그 아이콘으로 앱을 열고 <b>가입하거나 로그인</b>해요. 그다음 <b>알림 켜기</b>를 누르고 허용하면 끝이에요.</li></ol>
      <p class="hint">'홈 화면에 추가'가 안 보이면 공유 목록 맨 아래 '작업 편집'에서 추가할 수 있어요. 아이폰 알림은 iOS 16.4 이상에서 돼요.</p>`;
  } else {
    body = `${installEvt ? `<button class="btn wide" type="button" data-install>지금 홈 화면에 설치하기</button><p class="hint" style="margin:8px 0 14px">버튼이 안 되면 아래 방법으로 해 주세요.</p>` : ''}
      <ol class="steps">
      <li><b>크롬</b>: 오른쪽 위 ${ICON_DOTS} 버튼을 누르고 <b>홈 화면에 추가</b> 또는 <b>앱 설치</b>를 눌러요.</li>
      <li><b>설치</b>(또는 추가)를 누르면 홈 화면에 빨간 봉투 아이콘이 생겨요.</li>
      <li><b>삼성 인터넷</b>이라면 아래쪽 ≡ 메뉴 → <b>현재 페이지 추가</b> → <b>홈 화면</b>을 눌러요.</li>
      <li>홈 화면 아이콘으로 열고 <b>알림 켜기</b>를 누르면 카톡처럼 알림이 와요.</li></ol>`;
  }
  openSheet(`<h2>홈 화면에 추가하는 법</h2>${body}<button class="btn ghost wide" type="button" id="instClose" style="margin-top:10px">닫기</button>`);
  bindInstall($('#sheet'));
  $('#instClose').onclick = closeSheet;
}

/* ===== 로그인 전 화면 ===== */
const ENV_SVG = `<div class="candles" aria-hidden="true">
    <i class="candle" style="left:7%;top:46px;animation-delay:-1s"></i>
    <i class="candle" style="left:5%;top:215px;animation-delay:-3s"></i>
    <i class="candle" style="right:8%;top:52px;animation-delay:-2s"></i>
    <i class="candle" style="right:5%;top:228px;animation-delay:-4.5s"></i>
    <i class="candle" style="left:30%;top:168px;animation-delay:-5s;opacity:.6"></i></div>
  <svg class="env" viewBox="0 0 400 210" aria-hidden="true" style="stroke:none">
    <defs><linearGradient id="cs" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#1c2140"/><stop offset="1" stop-color="#0e1120"/></linearGradient>
      <radialGradient id="mg" cx=".5" cy=".5" r=".5"><stop offset="0" stop-color="#fff3cf" stop-opacity=".55"/><stop offset="1" stop-color="#fff3cf" stop-opacity="0"/></radialGradient></defs>
    <circle cx="318" cy="44" r="46" fill="url(#mg)"/>
    <path d="M330 22a24 24 0 1 0 6 40 20 20 0 1 1-6-40z" fill="#f4e6bf"/>
    <g fill="url(#cs)" stroke="rgba(216,180,106,.35)" stroke-width="1">
      <path d="M0 210 V170 Q60 150 120 166 T240 160 T400 168 V210 Z"/>
      <path d="M92 210 V120 h16 V96 l-8-26 l-8 26 v24 h-0 z"/>
      <path d="M128 210 V104 h22 V74 l-11-34 l-11 34 v30 z"/>
      <path d="M160 210 V128 h80 V210 z"/>
      <path d="M176 128 V92 h18 V66 l-9-30 l-9 30 v26 z"/>
      <path d="M206 128 V84 h26 V50 l-13-42 l-13 42 v34 z"/>
      <path d="M250 210 V112 h20 V86 l-10-30 l-10 30 v26 z"/>
      <path d="M284 210 V132 h14 V112 l-7-20 l-7 20 v20 z"/>
    </g>
    <g fill="#f6c86a">
      <rect x="136" y="116" width="5" height="8" rx="2"/><rect x="214" y="98" width="5" height="9" rx="2.5"/><rect x="223" y="98" width="5" height="9" rx="2.5"/>
      <rect x="183" y="104" width="4" height="7" rx="2"/><rect x="257" y="124" width="5" height="8" rx="2"/><rect x="98" y="132" width="4" height="7" rx="2"/>
      <rect x="176" y="146" width="6" height="9" rx="3" opacity=".8"/><rect x="196" y="146" width="6" height="9" rx="3"/><rect x="216" y="146" width="6" height="9" rx="3" opacity=".7"/>
      <path d="M192 210 v-26 a8 8 0 0 1 16 0 v26 z" opacity=".85"/></g>
    <g fill="#f4e6bf"><circle cx="40" cy="30" r="1"/><circle cx="90" cy="18" r="1.3"/><circle cx="150" cy="22" r=".9"/><circle cx="262" cy="16" r="1.1"/><circle cx="372" cy="100" r="1"/><circle cx="24" cy="96" r="1.2"/></g></svg>`;

function authShell(inner, sub) {
  $('#auth').innerHTML = `<div class="auth"><div class="auth-art"><h1>마니또 쪽지함</h1>
    <p>${esc(sub || '받은 쪽지 코드로 가입하면 익명 대화와 편지를 주고받을 수 있어요.')}</p>${ENV_SVG}</div>
    <div class="auth-card"><div class="stack">${inner}</div></div></div>`;
  $('#auth').hidden = false; $('#app').hidden = true; $('#boot').hidden = true;
}
function showLanding() {
  authShell(`${installCardHTML()}
    <button class="btn wide" id="goSign" type="button">가입하기</button>
    <button class="btn ghost wide" id="goLogin" type="button">아이디로 로그인</button>
    <button class="btn soft wide" id="goCreate" type="button">방장: 새 마니또 방 만들기</button>
    <button class="link" id="goJoin" type="button">예전에 받은 쪽지 코드가 있어요</button>`,
    '방장에게 받은 방 코드로 가입하고 내 이름을 고르세요. 방장이 시작하면 내가 몰래 챙길 사람이 나와요.');
  $('#goSign').onclick = () => showSignup();
  $('#goLogin').onclick = () => showLogin();
  $('#goCreate').onclick = () => showCreate();
  $('#goJoin').onclick = () => showJoin();
  bindInstall($('#auth'));
}

/* ===== 가입: 방 코드 + 아이디 → 내 이름 고르기 ===== */
function showSignup(msg, keep) {
  const k = keep || {};
  authShell(`<h2>가입하기</h2>
    <form id="sForm">
      <label class="field"><span>방 코드 (방장에게 받은 6자리 숫자)</span><input class="input" id="scode" inputmode="numeric" maxlength="6" autocomplete="off" value="${esc(k.code || '')}" required></label>
      <label class="field"><span>아이디 (영문 소문자·숫자 3~20자)</span><input class="input" id="sid" autocomplete="username" autocapitalize="none" spellcheck="false" value="${esc(k.id || '')}" required></label>
      <label class="field"><span>비밀번호 (4자 이상)</span><input class="input" id="spw" type="password" autocomplete="new-password" required></label>
      <label class="field"><span>비밀번호 한 번 더</span><input class="input" id="spw2" type="password" autocomplete="new-password" required></label>
      <button class="btn wide" type="submit">다음: 내 이름 고르기</button>
      <p class="err" id="serr">${esc(msg || '')}</p>
    </form>
    <button class="link" id="back" type="button">처음으로</button>`, '아이디와 비밀번호는 다음에 들어올 때 써요. 메모해 두세요.');
  $('#back').onclick = showLanding;
  $('#sForm').onsubmit = async e => {
    e.preventDefault();
    const code = $('#scode').value.replace(/\D/g, ''), id = $('#sid').value.trim().toLowerCase(), pw = $('#spw').value;
    const err = $('#serr'); err.textContent = '';
    if (code.length !== 6) { err.textContent = ERR.bad_room; return; }
    if (!/^[a-z0-9_]{3,20}$/.test(id)) { err.textContent = ERR.bad_id; return; }
    if (pw.length < 4) { err.textContent = ERR.bad_pw; return; }
    if (pw !== $('#spw2').value) { err.textContent = '두 비밀번호가 서로 달라요.'; return; }
    const b = e.target.querySelector('[type=submit]'); b.disabled = true;
    try { const room = await rpc('mn_room', { p_code: code }); showPickName({ code, id, pw }, room); }
    catch (er) { err.textContent = errText(er); b.disabled = false; }
  };
}
function showPickName(acc, room) {
  const names = room.names || [];
  authShell(`<h2>내 이름 고르기</h2>
    <p class="hint" style="margin:0 0 12px">꼭 <b>내 이름</b>을 골라 주세요. 다른 사람 이름을 고르면 그 사람의 비밀이 보이고, 한 번 고르면 바꿀 수 없어요.</p>
    <div class="pick" id="pick">${names.map(n => `<button type="button" class="btn ${n.taken ? 'ghost' : 'soft'} wide" data-n="${esc(n.name)}" ${n.taken ? 'disabled' : ''}>${esc(n.name)}${n.taken ? ' (가입함)' : ''}</button>`).join('')}</div>
    <div id="pickOk" hidden></div>
    <p class="err" id="perr"></p>
    <button class="link" id="back" type="button">뒤로</button>`, `${room.host ? room.host + '님의 마니또 방이에요.' : '마니또 방이에요.'}${room.budget ? ' 선물 예산은 ' + room.budget + '.' : ''}`);
  $('#back').onclick = () => showSignup('', { code: acc.code, id: acc.id });
  $('#pick').onclick = e => {
    const n = e.target.closest('[data-n]')?.dataset.n; if (!n) return;
    $('#pick').hidden = true;
    const ok = $('#pickOk'); ok.hidden = false;
    ok.innerHTML = `<div class="who-slip"><p class="label">이 이름으로 가입해요</p><b>${esc(n)}</b>님이 맞나요?</div>
      <button class="btn wide" type="button" id="yes">네, 제가 ${esc(n)}예요</button>
      <button class="btn ghost wide" type="button" id="no" style="margin-top:8px">다시 고를래요</button>`;
    $('#no').onclick = () => { ok.hidden = true; $('#pick').hidden = false; };
    $('#yes').onclick = async () => {
      $('#yes').disabled = true;
      try {
        const r = await rpc('mn_register_pick', { p_code: acc.code, p_name: n, p_username: acc.id, p_password: acc.pw });
        store.set('mn.onboard', 1); signIn(r.token);
      } catch (er) {
        if (er.message === 'id_taken' || er.message === 'bad_id' || er.message === 'bad_pw') { showSignup(errText(er), { code: acc.code }); return; }
        $('#perr').textContent = errText(er);
        if (er.message === 'name_taken') { try { showPickName(acc, await rpc('mn_room', { p_code: acc.code })); $('#perr').textContent = '그 이름은 방금 다른 사람이 가입했어요.'; } catch (e2) {} }
        else $('#yes').disabled = false;
      }
    };
  };
}

/* ===== 방장: 방 만들기 (추첨은 서버가 비밀리에) ===== */
function showCreate() {
  const D = store.get('mn.create') || { names: ['곽준영', '유엘이', '성준이', '이재민', '정다니엘', '정훈형제'], date: plusDays(14), budget: '1만 원', host: '곽준영' };
  const save = () => store.set('mn.create', D);
  const render = () => {
    const valid = D.names.map(n => n.trim()).filter(Boolean);
    authShell(`<h2>새 마니또 방 만들기</h2>
      <p class="hint" style="margin:0 0 6px">추첨은 서버가 비밀리에 해요. 방장도 누가 누구를 챙기는지 볼 수 없어요. 한 사람이 다음 사람을 챙기는 한 줄 고리라서, 자기 자신이나 서로를 뽑지 않아요.</p>
      <div class="names" id="names">${D.names.map((n, i) => `<div class="nm"><input class="input" data-i="${i}" value="${esc(n)}" aria-label="${i + 1}번째 이름"><button class="x2" type="button" data-del="${i}" aria-label="삭제">×</button></div>`).join('')}</div>
      <button class="btn ghost wide" id="add" type="button">사람 추가</button>
      <div class="grid2" style="margin-top:14px">
        <label class="field"><span>공개 예정일</span><input class="input" type="date" id="ddate" value="${esc(D.date)}"></label>
        <label class="field"><span>선물 예산</span><input class="input" id="dbud" value="${esc(D.budget)}"></label>
      </div>
      <label class="field"><span>방장 (나) — 공개 버튼을 누를 사람</span><select class="input" id="dhost">${valid.map(n => `<option ${n === D.host ? 'selected' : ''}>${esc(n)}</option>`).join('')}</select></label>
      <label class="field"><span>내 아이디 (영문 소문자·숫자 3~20자)</span><input class="input" id="cid" autocomplete="username" autocapitalize="none" spellcheck="false"></label>
      <label class="field"><span>비밀번호 (4자 이상)</span><input class="input" id="cpw" type="password" autocomplete="new-password"></label>
      <button class="btn wide" id="doCreate" type="button">방 만들고 비밀 추첨하기</button>
      <p class="err" id="derr"></p>
      <button class="link" id="back" type="button">처음으로</button>`, '방을 만들면 6자리 방 코드가 나와요. 단톡방에 앱 주소와 함께 올리면 돼요.');
    $('#names').oninput = e => { const i = e.target.dataset.i; if (i != null) { D.names[+i] = e.target.value; save(); } };
    $('#names').onchange = () => render();
    $('#names').onclick = e => { const i = e.target.dataset.del; if (i != null) { D.names.splice(+i, 1); save(); render(); } };
    $('#add').onclick = () => { D.names.push(''); save(); render(); const ins = document.querySelectorAll('#names input'); ins[ins.length - 1].focus(); };
    $('#ddate').onchange = e => { D.date = e.target.value; save(); };
    $('#dbud').oninput = e => { D.budget = e.target.value; save(); };
    $('#dhost').onchange = e => { D.host = e.target.value; save(); };
    $('#doCreate').onclick = async e => {
      const b = e.currentTarget, err = $('#derr'); err.textContent = '';
      const names = D.names.map(n => n.trim()).filter(Boolean);
      if (names.length < 3) { err.textContent = ERR.bad_names; return; }
      if (new Set(names).size !== names.length) { err.textContent = ERR.dup_names; return; }
      const host = $('#dhost').value;
      b.disabled = true;
      try {
        const r = await rpc('mn_create_game', { p_names: names, p_date: D.date || '', p_budget: (D.budget || '').trim(), p_host: host, p_username: $('#cid').value, p_password: $('#cpw').value });
        store.set('mn.newRoom', 1); signIn(r.token);
      } catch (er) { err.textContent = errText(er); b.disabled = false; }
    };
    $('#back').onclick = () => S.token ? enterApp() : showLanding();
  };
  render();
}
function inviteText(st) {
  const d = korDate(st.game.reveal_date), b = st.game.budget;
  return `[마니또] 우리 마니또 시작해요!\n1. 아래 주소를 열고 '가입하기'를 눌러요.\n${APP_URL}\n2. 방 코드 ${st.game.code} 를 넣고 아이디·비밀번호를 만들어요.\n3. 목록에서 꼭 내 이름을 골라요.\n4. 모두 들어오면 방장이 시작을 눌러요. 그때 내가 몰래 챙길 사람이 나와요.\n\n카톡에서 주소를 누르면 사파리·크롬으로 넘어가요. 앱 첫 화면의 '홈 화면에 추가' 안내대로 하면 앱처럼 쓰고 카톡처럼 알림도 와요. (아이폰은 홈 화면에 먼저 추가한 뒤 그 아이콘에서 가입하면 편해요)` +
    (d ? `\n공개 예정일: ${d} (방장이 공개 버튼을 누르면 공개돼요)` : '') + (b ? `\n선물 예산: ${b}` : '');
}
async function copyInvite() {
  const t = inviteText(S.st);
  try { await navigator.clipboard.writeText(t); toast('안내 메시지를 복사했어요. 단톡방에 붙여 넣으세요.'); }
  catch (e) { openSheet(`<h2>안내 메시지</h2><p class="hint">아래 글을 길게 눌러 복사하세요.</p><textarea class="copybox" readonly>${esc(t)}</textarea>`); }
}
function openRoomSheet() {
  const st = S.st;
  openSheet(`<h2>방을 만들었어요!</h2>
    <p>방 코드는 <b class="disp" style="font-size:30px;color:var(--red);letter-spacing:2px">${esc(st.game.code)}</b> 예요.</p>
    <p class="label">단톡방에 앱 주소와 방 코드를 올려 주세요. 친구들은 가입하고 자기 이름만 고르면 돼요. 모두 들어온 걸 확인한 뒤 '마니또 시작하기'를 누르면 그때 각자 챙길 사람이 나와요. 추첨 결과는 방장도 볼 수 없어요.</p>
    <button class="btn wide" type="button" id="cpInv" style="margin-top:14px">단톡방 안내 메시지 복사</button>
    <button class="btn ghost wide" type="button" id="rLater" style="margin-top:8px">시작하기</button>`);
  $('#cpInv').onclick = copyInvite;
  $('#rLater').onclick = closeSheet;
}

function showLogin(msg) {
  authShell(`<h2>로그인</h2>
    <form id="loginForm">
      <label class="field"><span>아이디</span><input class="input" id="lid" autocomplete="username" autocapitalize="none" spellcheck="false" required></label>
      <label class="field"><span>비밀번호</span><input class="input" id="lpw" type="password" autocomplete="current-password" required></label>
      <button class="btn wide" type="submit">로그인</button>
      <p class="err" id="lerr">${esc(msg || '')}</p>
    </form>
    <button class="link" id="back" type="button">처음으로</button>`, '가입할 때 정한 아이디로 들어와요.');
  $('#back').onclick = showLanding;
  $('#loginForm').onsubmit = async e => {
    e.preventDefault();
    const b = e.submitter || $('#loginForm button'); b.disabled = true; $('#lerr').textContent = '';
    try {
      const r = await rpc('mn_login', { p_username: $('#lid').value, p_password: $('#lpw').value });
      signIn(r.token);
    } catch (er) { $('#lerr').textContent = errText(er); b.disabled = false; }
  };
}
function showJoin(prefill) {
  const slip = prefill ? decode(prefill) : null;
  if (!slip) {
    authShell(`<h2>쪽지 코드 넣기</h2>
      <p class="hint" style="margin:0 0 12px">진행자에게 받은 카톡 메시지를 통째로 붙여 넣어도 돼요.</p>
      <form id="codeForm">
        <label class="field"><span>쪽지 코드</span><textarea class="input" id="code" rows="3" autocomplete="off" spellcheck="false" required></textarea></label>
        <button class="btn wide" type="submit">다음</button>
        <p class="err" id="cerr"></p>
      </form>
      <button class="link" id="back" type="button">처음으로</button>`);
    $('#back').onclick = showLanding;
    $('#codeForm').onsubmit = e => {
      e.preventDefault();
      const v = $('#code').value;
      if (decode(v)) showJoin(v); else $('#cerr').textContent = ERR.bad_code;
    };
    return;
  }
  authShell(`<h2>아이디 만들기</h2>
    <div class="who-slip"><p class="label">이 쪽지의 주인</p><b>${esc(slip.n)}</b>님</div>
    <form id="joinForm">
      <label class="field"><span>아이디 (영문 소문자·숫자)</span><input class="input" id="jid" autocomplete="username" autocapitalize="none" spellcheck="false" required></label>
      <label class="field"><span>비밀번호 (4자 이상)</span><input class="input" id="jpw" type="password" autocomplete="new-password" required></label>
      <label class="field"><span>비밀번호 한 번 더</span><input class="input" id="jpw2" type="password" autocomplete="new-password" required></label>
      <button class="btn wide" type="submit">가입하고 시작하기</button>
      <p class="err" id="jerr"></p>
    </form>
    <button class="link" id="notMe" type="button">제 쪽지가 아니에요</button>`, `${slip.n}님, 다음부터는 이 아이디로 들어오면 돼요.`);
  $('#notMe').onclick = () => { history.replaceState(null, '', location.pathname); showLanding(); };
  $('#joinForm').onsubmit = async e => {
    e.preventDefault();
    const err = $('#jerr'); err.textContent = '';
    if ($('#jpw').value !== $('#jpw2').value) { err.textContent = '두 비밀번호가 서로 달라요.'; return; }
    const b = $('#joinForm button'); b.disabled = true;
    try {
      const r = await rpc('mn_register', {
        p_game: slip.g || 'g1', p_name: slip.n, p_target: slip.t, p_date: slip.d || '', p_budget: slip.b || '',
        p_username: $('#jid').value, p_password: $('#jpw').value, p_host: !!slip.h
      });
      history.replaceState(null, '', location.pathname);
      store.set('mn.onboard', 1);
      signIn(r.token);
    } catch (er) {
      err.textContent = errText(er); b.disabled = false;
      if (er.message === 'name_taken') setTimeout(() => showLogin(ERR.name_taken), 1400);
    }
  };
}

/* ===== 로그인 후 ===== */
function signIn(token) {
  S.token = token; store.set('mn.token', token);
  enterApp();
}
async function signOut(expired) {
  const t = S.token; S.token = null; store.set('mn.token', null);
  S.st = null; S.letters = null; S.msgs = { group: [], out: [], in: [] }; S.last = { group: 0, out: 0, in: 0 };
  closeChat(); closeSheet();
  if (!expired && t) rpc('mn_logout', { p_token: t }).catch(() => {});
  showLogin(expired ? ERR.login : '');
}
async function enterApp() {
  $('#auth').hidden = true; $('#boot').hidden = true; $('#app').hidden = false;
  await refreshState();
  if (!S.st) return;
  render(); window.scrollTo(0, 0);
  syncPush();
  routeHash();
  if (store.get('mn.newRoom')) { store.set('mn.newRoom', null); openRoomSheet(); }
  else if (store.get('mn.onboard')) { store.set('mn.onboard', null); openNotifySheet(true); }
}
async function refreshState() {
  try {
    S.st = await rpc('mn_state', { p_token: S.token });
    S.lastState = Date.now();
    paintDots();
  } catch (e) {
    if (e.message !== 'login') toast(errText(e));
  }
}
function unreadTotal() {
  const st = S.st; if (!st) return 0;
  return ['group', 'out', 'in'].reduce((a, k) => a + (st.rooms?.[k]?.unread || 0), 0) + (st.letters_unread || 0);
}
function paintDots() {
  const st = S.st; if (!st) return;
  $('#dotChats').hidden = !['group', 'out', 'in'].some(k => st.rooms?.[k]?.unread);
  $('#dotLetters').hidden = !st.letters_unread;
  try { const n = unreadTotal(); if ('setAppBadge' in navigator) n ? navigator.setAppBadge(n) : navigator.clearAppBadge(); } catch (e) {}
}

$('#tabs').addEventListener('click', e => {
  const b = e.target.closest('button[data-tab]'); if (!b) return;
  S.tab = b.dataset.tab; render(); window.scrollTo(0, 0);
});
function render() {
  const st = S.st; if (!st) return;
  document.querySelectorAll('#tabs button').forEach(b => b.classList.toggle('on', b.dataset.tab === S.tab));
  $('#hello').textContent = { home: st.me.name + (st.game.started ? '님의 쪽지' : '님, 환영해요'), chats: '대화', letters: '편지함', reveal: '공개하는 날' }[S.tab];
  ({ home: renderHome, chats: renderChats, letters: renderLetters, reveal: renderReveal })[S.tab]();
}

const MISSIONS = [
  '들키지 않게 응원 한마디 건네기',
  '그 사람을 위해 매일 한 번 기도하기',
  '좋아하는 음료나 간식을 몰래 챙겨 주기',
  '그 사람의 수고를 기억해 두었다가 칭찬하기',
  '공개하는 날, 손편지와 선물 건네기'
];

function notifyCardHTML() {
  if (pushOK() && Notification.permission === 'granted' && store.get('mn.pushOn')) return '';
  let body;
  if (pushOK() && Notification.permission === 'denied') body = '알림이 꺼져 있어요. 아이폰 설정 > 알림 > 마니또에서 켤 수 있어요.';
  else if (pushOK()) body = '새 메시지와 편지가 오면 카톡처럼 알려 드려요.';
  else if (isIOS() && !isStandalone()) body = '아이폰은 홈 화면에 추가한 앱에서만 알림을 받을 수 있어요.';
  else body = '이 브라우저는 알림을 지원하지 않아요. 앱을 열면 새 소식이 보여요.';
  const btn = pushOK() && Notification.permission !== 'denied' ? '알림 켜기' : (isIOS() && !isStandalone() ? '홈 화면에 추가하는 법' : '');
  return `<section class="card"><h2>알림</h2><p class="label">${esc(body)}</p>${btn ? `<div class="row"><button class="btn soft" type="button" id="notifyBtn">${btn}</button></div>` : ''}</section>`;
}
function bindNotifyBtn() {
  const b = $('#notifyBtn'); if (!b) return;
  b.onclick = () => pushOK() ? enablePush() : (isMobile() && !isStandalone() ? openInstallSheet() : openNotifySheet());
}

function renderWaiting() {
  const st = S.st, me = st.me, roster = st.roster || [];
  const left = roster.filter(r => !r.joined).length;
  $('#main').innerHTML = `
    <section class="card slip">
      <p class="label">시작을 기다리는 중</p>
      <div class="seal"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2.8l2.7 5.6 6.1.9-4.4 4.3 1 6.1-5.4-2.9-5.4 2.9 1-6.1-4.4-4.3 6.1-.9z"/></svg></div>
      <p class="name" style="font-size:clamp(30px,9vw,40px)">${left ? '아직 ' + left + '명이 안 왔어요' : '모두 들어왔어요'}</p>
      <p class="wish">방장${st.game.host ? '(' + esc(st.game.host) + ')' : ''}이 모두 들어온 걸 확인하고 시작하면, 내가 몰래 챙길 사람이 나와요. 짝은 이미 비밀리에 정해져 있어요.</p>
      <div class="row"><button class="btn" type="button" id="waitGroup">익명 단체방에서 기다리기</button></div>
    </section>
    <section class="card"><h2>들어온 사람</h2>
      <div class="prompts" style="margin-top:10px">${roster.map(r => `<span class="chip ${r.joined ? 'hot' : ''}">${esc(r.name)}${r.joined ? '' : ' (아직)'}</span>`).join('')}</div>
    </section>
    ${me.is_host ? `<section class="card"><h2>방장 메뉴</h2>
      <p class="label">방 코드 <b style="color:var(--red);font-size:18px;letter-spacing:1px">${esc(st.game.code || '')}</b> · ${roster.length - left}명 / ${roster.length}명 들어옴</p>
      <div class="row"><button class="btn soft" type="button" id="hostInv">단톡방 안내 메시지 복사</button></div>
      <div class="row"><button class="btn wide" type="button" id="startBtn">마니또 시작하기</button></div>
      <p class="hint">누르면 모두에게 알림이 가고, 각자 챙길 사람이 나와요.</p></section>` : ''}
    <section class="card">
      <h2>비밀 친구에게 남길 힌트</h2>
      <form id="wishForm">
        <label class="field"><span>좋아하는 것, 요즘 필요한 것을 적어 두면 나를 챙길 친구가 볼 수 있어요</span>
        <textarea class="input" id="wishIn" maxlength="300" rows="2" style="min-height:76px">${esc(me.wish)}</textarea></label>
        <button class="btn small ghost" type="submit">힌트 저장</button>
      </form>
    </section>
    ${notifyCardHTML()}`;
  $('#waitGroup').onclick = () => openChat('group');
  const hi = $('#hostInv'); if (hi) hi.onclick = copyInvite;
  const sb = $('#startBtn');
  if (sb) sb.onclick = async () => {
    if (!sb.dataset.armed) {
      sb.dataset.armed = 1;
      sb.textContent = left ? `아직 ${left}명이 안 들어왔어요. 그래도 시작하려면 한 번 더` : '한 번 더 누르면 시작해요';
      setTimeout(() => { if (sb.isConnected) { delete sb.dataset.armed; sb.textContent = '마니또 시작하기'; } }, 5000);
      return;
    }
    sb.disabled = true;
    try {
      await rpc('mn_start', { p_token: S.token });
      fetch(`${SB}/functions/v1/mn-notify`, { method: 'POST', headers: { apikey: KEY, 'Content-Type': 'application/json' }, body: JSON.stringify({ token: S.token, start: true }) }).catch(() => {});
      await refreshState(); render(); toast('마니또를 시작했어요!');
    } catch (er) { toast(errText(er)); sb.disabled = false; }
  };
  $('#wishForm').onsubmit = async e => {
    e.preventDefault();
    try { await rpc('mn_wish', { p_token: S.token, p_text: $('#wishIn').value }); S.st.me.wish = $('#wishIn').value.trim(); toast('힌트를 저장했어요. 나를 챙길 친구만 볼 수 있어요.'); }
    catch (er) { toast(errText(er)); }
  };
  bindNotifyBtn();
}

function renderHome() {
  if (!S.st.game.started) { renderWaiting(); return; }
  const st = S.st, me = st.me, dd = dday(st);
  const targetLine = st.target.joined
    ? (st.target.wish ? `<p class="wish">${esc(me.target)}님이 남긴 힌트: ${esc(st.target.wish)}</p>` : `<p class="wish">${esc(me.target)}님은 아직 힌트를 남기지 않았어요.</p>`)
    : `<p class="wish">${esc(me.target)}님은 아직 가입 전이에요. 먼저 보낸 대화와 편지는 가입하면 볼 수 있어요.</p>`;
  const others = (st.names || []).filter(n => n !== me.name);
  $('#main').innerHTML = `
    <section class="card slip">
      <p class="label">내가 몰래 챙기는 사람</p>
      <div class="seal"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2.8l2.7 5.6 6.1.9-4.4 4.3 1 6.1-5.4-2.9-5.4 2.9 1-6.1-4.4-4.3 6.1-.9z"/></svg></div>
      <p class="name ${S.peek ? '' : 'hide'}" id="tname">${esc(me.target)}</p>
      <button class="peek" id="peek" type="button">${S.peek ? '이름 가리기' : '눌러서 이름 보기'}</button>
      ${targetLine}
      <div class="row"><button class="btn" type="button" data-chat="out">비밀 대화</button><button class="btn ghost" type="button" data-write="out">편지 쓰기</button></div>
    </section>
    <section class="card">
      <h2>나를 챙기는 비밀 친구</h2>
      <p class="label">${st.angel.joined ? '누군가 나를 몰래 챙기고 있어요. 공개될 때까지 누군지 몰라요.' : '나를 챙길 친구가 아직 가입하지 않았어요.'}</p>
      <div class="row"><button class="btn soft" type="button" data-chat="in" ${st.angel.joined ? '' : 'disabled'}>비밀 친구와 대화</button><button class="btn ghost" type="button" data-write="in" ${st.angel.joined ? '' : 'disabled'}>답장 편지</button></div>
      <form id="wishForm" style="margin-top:16px">
        <label class="field"><span>비밀 친구에게 남기는 힌트 (좋아하는 것, 요즘 필요한 것)</span>
        <textarea class="input" id="wishIn" maxlength="300" rows="2" style="min-height:76px">${esc(me.wish)}</textarea></label>
        <button class="btn small ghost" type="submit">힌트 저장</button>
      </form>
    </section>
    <section class="card">
      <h2>${st.game.revealed ? '공개됐어요!' : '공개하는 날'} ${st.game.revealed || dd == null ? '' : dd > 0 ? `<span class="chip hot">D-${dd}</span>` : '<span class="chip hot">곧 공개</span>'}</h2>
      <p class="label">${st.game.revealed ? '공개 탭에서 모두의 짝을 확인해 보세요.' : (st.game.reveal_date ? '공개 예정일은 ' + korDate(st.game.reveal_date) + '이에요. ' : '') + '방장' + (st.game.host ? '(' + esc(st.game.host) + ')' : '') + '이 공개 버튼을 누르면 모든 짝과 익명 이름표가 공개되고, 봉인 편지가 열려요.'}${st.game.budget ? ' 선물 예산은 ' + esc(st.game.budget) + '이에요.' : ''}</p>
      ${st.game.revealed ? '' : `<label class="field" style="margin:14px 0 0"><span>내 비밀 친구는 누구일까? (공개되면 맞혔는지 알려 드려요)</span>
        <select class="input" id="guess"><option value="">아직 모르겠어요</option>${others.map(n => `<option ${me.guess === n ? 'selected' : ''}>${esc(n)}</option>`).join('')}</select></label>`}
    </section>
    ${st.me.is_host && st.game.code ? `<section class="card"><h2>방장 메뉴</h2>
      <p class="label">방 코드 <b style="color:var(--red);font-size:18px;letter-spacing:1px">${esc(st.game.code)}</b> · 지금 ${st.game.members}명 가입 (전체 ${(st.roster || []).length}명)</p>
      <div class="row"><button class="btn soft" type="button" id="hostInv">단톡방 안내 메시지 복사</button></div></section>` : ''}
    ${notifyCardHTML()}
    <details class="card"><summary>몰래 미션 보기</summary><ul class="missions">${MISSIONS.map(m => `<li>${esc(m)}</li>`).join('')}</ul></details>`;
  $('#peek').onclick = () => { S.peek = !S.peek; renderHome(); };
  $('#main').querySelectorAll('[data-chat]').forEach(b => b.onclick = () => openChat(b.dataset.chat));
  $('#main').querySelectorAll('[data-write]').forEach(b => b.onclick = () => openCompose(b.dataset.write));
  $('#wishForm').onsubmit = async e => {
    e.preventDefault();
    try { await rpc('mn_wish', { p_token: S.token, p_text: $('#wishIn').value }); S.st.me.wish = $('#wishIn').value.trim(); toast('힌트를 저장했어요. 비밀 친구만 볼 수 있어요.'); }
    catch (er) { toast(errText(er)); }
  };
  const g = $('#guess');
  if (g) g.onchange = async () => {
    try { await rpc('mn_guess', { p_token: S.token, p_name: g.value }); S.st.me.guess = g.value || null; toast(g.value ? g.value + '님으로 찍어 두었어요.' : '추측을 지웠어요.'); }
    catch (er) { toast(errText(er)); }
  };
  const hi = $('#hostInv'); if (hi) hi.onclick = copyInvite;
  bindNotifyBtn();
}

const ROOM = {
  group: st => ({ t: '익명 단체방', av: '단', cls: 'g', sub: `여기서 나는 '익명의 ${st.me.alias}'예요` }),
  out: st => st.me.target ? ({ t: st.me.target, av: st.me.target.slice(0, 1), cls: 'o', sub: `${st.me.target}님은 내가 누군지 몰라요` }) : ({ t: '내가 챙길 친구', av: '?', cls: 'o', sub: '마니또가 시작되면 열려요' }),
  in: st => ({ t: st.game.revealed && st.angel.name ? st.angel.name + ' (비밀 친구)' : '비밀 친구', av: '?', cls: 'i', sub: st.game.revealed ? '공개됐어요! 나를 챙겨 준 친구예요' : '나를 챙기는 친구예요. 누군지는 공개되면 알 수 있어요' })
};
function renderChats() {
  const st = S.st;
  const row = k => {
    const r = ROOM[k](st), info = st.rooms?.[k] || {}, last = info.last;
    const locked = k !== 'group' && !st.game.started;
    const disabled = locked || (k === 'in' && !st.angel.joined);
    const prev = locked ? '마니또가 시작되면 열려요' : disabled ? '비밀 친구가 가입하면 열려요' : last ? (last.mine ? '나: ' : '') + last.body : '아직 대화가 없어요';
    return `<button class="room" type="button" data-room="${k}" ${disabled ? 'disabled' : ''}>
      <span class="ava ${r.cls}">${esc(r.av)}</span>
      <span class="room-t"><b>${esc(r.t)}</b><span>${esc(prev)}</span></span>
      <span class="room-m"><span>${last ? esc(ago(last.at)) : ''}</span>${info.unread ? `<span class="badge">${info.unread > 99 ? '99+' : info.unread}</span>` : ''}</span></button>`;
  };
  $('#main').innerHTML = `<div class="rooms">${row('group')}${row('out')}${row('in')}</div>
    <p class="note">익명 단체방에서는 모두 동물이나 겨울 이름으로 보여요. 방장이 공개하면 모든 익명이 풀리니, 그날 웃으며 볼 수 있는 말로 나눠 주세요.</p>`;
  $('#main').querySelectorAll('[data-room]').forEach(b => b.onclick = () => openChat(b.dataset.room));
}

/* ===== 대화방 ===== */
const chat = $('#chat'), log = $('#chatLog'), input = $('#chatIn');
function openChat(kind) {
  const st = S.st;
  if (kind !== 'group' && !st.game.started) { toast(ERR.not_started); return; }
  if (kind === 'in' && !st.angel.joined) { toast(ERR.no_angel); return; }
  S.chat = kind;
  const r = ROOM[kind](st);
  $('#chatTitle').textContent = r.t; $('#chatSub').textContent = r.sub;
  chat.hidden = false; document.body.style.overflow = 'hidden';
  fitViewport();
  paintChat(true);
  loadChat(true);
  if (location.hash !== '#chat-' + kind) history.pushState({ chat: kind }, '', '#chat-' + kind);
}
function closeChat() {
  if (chat.hidden) return;
  chat.hidden = true; S.chat = null; document.body.style.overflow = '';
  input.blur();
  if (S.st) { refreshState().then(() => S.tab === 'chats' || S.tab === 'home' ? render() : paintDots()); }
}
$('#chatBack').onclick = () => { if (history.state && history.state.chat) history.back(); else closeChat(); };
window.addEventListener('popstate', () => { if (!chat.hidden && !location.hash.startsWith('#chat-')) closeChat(); if (!$('#sheetWrap').hidden) closeSheet(); });

async function loadChat(first) {
  const k = S.chat; if (!k) return;
  try {
    const rows = await rpc('mn_list', { p_token: S.token, p_kind: k, p_after: S.last[k] || 0 });
    if (k !== S.chat) return;
    if (rows && rows.length) {
      const have = new Set(S.msgs[k].map(m => m.id));
      S.msgs[k] = S.msgs[k].filter(m => !m.pending || !rows.some(r => r.mine && r.body === m.body));
      rows.forEach(r => { if (!have.has(r.id)) S.msgs[k].push(r); });
      S.msgs[k].sort((a, b) => (a.pending ? 1e15 : a.id) - (b.pending ? 1e15 : b.id));
      S.last[k] = Math.max(S.last[k] || 0, ...rows.map(r => r.id));
      paintChat(first || nearBottom());
      rpc('mn_read', { p_token: S.token, p_key: k, p_last: S.last[k] }).catch(() => {});
    } else if (first) paintChat(true);
  } catch (e) { if (first) toast(errText(e)); }
}
const nearBottom = () => log.scrollHeight - log.scrollTop - log.clientHeight < 120;
const COLORS = ['#56708f', '#3d5a4b', '#6b5a86', '#9a6b3f', '#3f6f78', '#8e4a5a', '#5d6438', '#3c4f80'];
const colorOf = s => { let h = 0; for (const c of String(s)) h = (h * 31 + c.charCodeAt(0)) >>> 0; return COLORS[h % COLORS.length]; };
function paintChat(stick) {
  const k = S.chat, list = S.msgs[k] || [];
  if (!list.length) {
    const st = S.st;
    const tip = k === 'group' ? '첫 인사를 남겨 보세요. 모두 익명으로 보여요.'
      : k === 'out' ? (st.target.joined ? `${st.me.target}님에게 비밀 친구로 말을 걸어 보세요.` : `${st.me.target}님이 가입하면 이 대화를 볼 수 있어요. 먼저 남겨 둬도 돼요.`)
      : '나를 챙기는 친구에게 고맙다고 말해 보세요.';
    log.innerHTML = `<p class="empty">${esc(tip)}</p>`; return;
  }
  let html = '', prevDay = '', prev = null;
  for (const m of list) {
    const day = dKey(m.at);
    if (day !== prevDay) { html += `<div class="day"><span>${esc(dFmt(m.at))}</span></div>`; prevDay = day; prev = null; }
    const same = prev && prev.who === m.who && prev.mine === m.mine && (new Date(m.at) - new Date(prev.at)) < 180000;
    const showTime = true;
    if (m.mine) {
      html += `<div class="msg me ${same ? '' : 'first'} ${m.pending ? 'pending' : ''}"><span class="time">${m.pending ? '보내는 중' : esc(tFmt(m.at))}</span><div class="col"><div class="bub">${esc(m.body)}</div></div></div>`;
    } else {
      const label = m.who;
      const mini = k === 'group' ? esc((m.tag || label).slice(0, 2)) : k === 'in' ? '?' : esc(label.slice(0, 1));
      const bg = k === 'group' ? colorOf(m.tag || label) : k === 'in' ? '#8e2034' : '#142039';
      html += `<div class="msg ${same ? '' : 'first'}"><span class="mini ${same ? 'blank' : ''}" style="background:${bg}">${mini}</span><div class="col">${same ? '' : `<div class="who">${esc(label)}</div>`}<div class="bub">${esc(m.body)}</div></div>${showTime ? `<span class="time">${esc(tFmt(m.at))}</span>` : ''}</div>`;
    }
    prev = m;
  }
  log.innerHTML = html;
  if (stick) log.scrollTop = log.scrollHeight;
}
function autoGrow() { input.style.height = 'auto'; input.style.height = Math.min(input.scrollHeight, 140) + 'px'; }
input.addEventListener('input', autoGrow);
input.addEventListener('keydown', e => {
  if (e.key === 'Enter' && !e.shiftKey && !e.isComposing && matchMedia('(hover:hover)').matches) { e.preventDefault(); $('#chatForm').requestSubmit(); }
});
$('#chatForm').addEventListener('submit', async e => {
  e.preventDefault();
  const k = S.chat, body = input.value.trim();
  if (!k || !body) return;
  input.value = ''; autoGrow(); input.focus();
  const temp = { id: 'p' + Date.now(), pending: true, mine: true, body, at: new Date().toISOString(), who: '나' };
  S.msgs[k].push(temp); paintChat(true);
  try {
    const r = await rpc('mn_send', { p_token: S.token, p_kind: k, p_body: body });
    notify(r.id);
    await loadChat(false);
    S.msgs[k] = S.msgs[k].filter(m => m !== temp); paintChat(nearBottom());
  } catch (er) {
    S.msgs[k] = S.msgs[k].filter(m => m !== temp); paintChat(true);
    input.value = body; autoGrow(); toast(errText(er));
  }
});
/* 키보드가 올라와도 입력창이 키보드 바로 위에 붙도록 (카톡처럼) */
function fitViewport() {
  const vv = window.visualViewport;
  if (!vv || chat.hidden) return;
  chat.style.height = vv.height + 'px';
  chat.style.top = vv.offsetTop + 'px';
  chat.classList.toggle('kb', vv.height < window.innerHeight - 120);
  if (document.activeElement === input) log.scrollTop = log.scrollHeight;
}
if (window.visualViewport) { visualViewport.addEventListener('resize', fitViewport); visualViewport.addEventListener('scroll', fitViewport); }
input.addEventListener('focus', () => setTimeout(fitViewport, 250));

/* ===== 편지 ===== */
const DECOS = [['snow', '눈송이'], ['pine', '솔잎'], ['star', '별밤'], ['candle', '촛불']];
async function loadLetters() {
  try {
    S.letters = await rpc('mn_list', { p_token: S.token, p_kind: 'letters', p_after: 0 });
    if (S.tab === 'letters') paintLetters();
    const got = (S.letters || []).filter(l => !l.mine);
    if (got.length) rpc('mn_read', { p_token: S.token, p_key: 'letters', p_last: Math.max(...got.map(l => l.id)) }).then(() => { S.st.letters_unread = 0; paintDots(); }).catch(() => {});
  } catch (e) { toast(errText(e)); }
}
function renderLetters() {
  if (!S.st.game.started) { $('#main').innerHTML = `<section class="card"><h2>편지함</h2><p class="label">마니또가 시작되면 내가 챙길 친구에게 편지를 쓰고, 비밀 친구의 편지를 받을 수 있어요.</p></section>`; return; }
  $('#main').innerHTML = `<div class="seg" role="tablist"><button type="button" data-seg="in" class="${S.letterSeg === 'in' ? 'on' : ''}">받은 편지</button><button type="button" data-seg="out" class="${S.letterSeg === 'out' ? 'on' : ''}">보낸 편지</button></div>
    <div id="ltList"><p class="note">편지를 불러오는 중…</p></div>
    <button class="btn wide" type="button" id="writeBtn" style="margin-top:16px">편지 쓰기</button>
    <p class="note">편지는 대화보다 천천히 오래 남는 마음이에요. 받는 사람은 쓰는 사람이 생각하는 것보다 훨씬 더 기뻐한다는 연구가 있어요.</p>`;
  $('#main').querySelectorAll('[data-seg]').forEach(b => b.onclick = () => { S.letterSeg = b.dataset.seg; renderLetters(); });
  $('#writeBtn').onclick = () => openCompose();
  if (S.letters) paintLetters();
  loadLetters();
}
function letterWho(l) {
  const st = S.st;
  if (l.mine) return l.dir === 'out' ? st.me.target + '에게' : (st.game.revealed && st.angel.name ? st.angel.name + '에게' : '비밀 친구에게');
  return l.dir === 'out' ? st.me.target + '님이' : (l.who === '비밀 친구' ? '비밀 친구가' : l.who + '님이');
}
function cardWho(l) {
  const st = S.st;
  if (l.mine) return letterWho(l);
  return l.dir === 'out' ? st.me.target + '님의 답장' : (l.who === '비밀 친구' ? '비밀 친구의 편지' : l.who + '님의 편지');
}
function paintLetters() {
  const el = $('#ltList'); if (!el) return;
  const list = (S.letters || []).filter(l => S.letterSeg === 'in' ? !l.mine : l.mine).slice().reverse();
  if (!list.length) {
    el.innerHTML = `<p class="note">${S.letterSeg === 'in' ? '아직 받은 편지가 없어요. 먼저 마음을 전해 보면 답장이 올지도 몰라요.' : '아직 보낸 편지가 없어요.'}</p>`; return;
  }
  const seenMax = store.get('mn.seenLetter') || 0;
  el.innerHTML = `<div class="letters">${list.map(l => `<button type="button" class="lt d-${esc(l.deco)} ${!l.mine && l.id > seenMax ? 'new' : ''}" data-l="${l.id}">
      <b>${esc(cardWho(l))}</b><small>${l.sealed && l.body == null ? '공개되면 열려요' : esc(ago(l.at))}${l.sealed && l.body != null ? ' · 봉인' : ''}</small></button>`).join('')}</div>`;
  el.querySelectorAll('[data-l]').forEach(b => b.onclick = () => openLetter(+b.dataset.l));
}
function openLetter(id) {
  const l = (S.letters || []).find(x => x.id === id); if (!l) return;
  if (!l.mine) store.set('mn.seenLetter', Math.max(store.get('mn.seenLetter') || 0, id));
  const locked = l.body == null;
  openSheet(`<h2>${esc(letterWho(l))} 보낸 편지</h2>
    ${locked ? `<div class="paper d-${esc(l.deco)}"><b>봉인된 편지예요.</b>\n방장이 마니또를 공개하면 열 수 있어요. 그때까지 두근두근 기다려 주세요.</div>`
             : `<div class="paper d-${esc(l.deco)}">${esc(l.body)}</div>`}
    <p class="hint">${esc(ago(l.at))}에 보냄${l.sealed ? ', 공개되면 열리는 봉인 편지' : ''}</p>
    ${!l.mine ? `<div class="row" style="display:flex;margin-top:14px"><button class="btn wide" type="button" id="replyBtn">답장 쓰기</button></div>` : ''}`);
  const rb = $('#replyBtn'); if (rb) rb.onclick = () => openCompose(l.dir);
  if (S.tab === 'letters') paintLetters();
}
const PROMPTS = ['요즘 네가 ~하는 모습을 봤어.', '고마웠던 순간은 ', '너를 위해 기도하는 건 ', '너는 이런 점이 참 좋아. ', '공개하는 날 꼭 하고 싶은 말은 '];
function openCompose(kind) {
  const st = S.st;
  if (!st.game.started) { toast(ERR.not_started); return; }
  const canIn = st.angel.joined;
  kind = kind === 'in' && canIn ? 'in' : (kind || 'out');
  let deco = 'snow';
  const draft = store.get('mn.draft') || '';
  openSheet(`<h2>편지 쓰기</h2>
    <form id="ltForm">
      <div class="radio">
        <label><input type="radio" name="to" value="out" ${kind === 'out' ? 'checked' : ''}><span><b>${esc(st.me.target)}</b>에게 <small class="hint">비밀 친구로, 내 이름 없이 가요</small></span></label>
        <label><input type="radio" name="to" value="in" ${kind === 'in' ? 'checked' : ''} ${canIn ? '' : 'disabled'}><span><b>나를 챙기는 비밀 친구</b>에게 <small class="hint">${canIn ? '내 이름으로 가요' : '아직 가입 전이에요'}</small></span></label>
      </div>
      <p class="label">편지지</p>
      <div class="decos" id="decos">${DECOS.map(([k, n]) => `<button type="button" class="d-${k} ${k === deco ? 'on' : ''}" data-deco="${k}" aria-label="${n}"></button>`).join('')}</div>
      <div class="prompts" id="prompts">${PROMPTS.map(p => `<button type="button">${esc(p)}</button>`).join('')}</div>
      <label class="field"><span>마음을 담아 적어 주세요</span><textarea class="input" id="ltBody" maxlength="3000" rows="7">${esc(draft)}</textarea></label>
      <label class="toggle"><input type="checkbox" id="ltSeal"><span>마니또가 공개되면 열리게 봉인하기</span></label>
      <button class="btn wide" type="submit">편지 보내기</button>
      <p class="err" id="lterr"></p>
    </form>`);
  $('#decos').onclick = e => { const d = e.target.dataset.deco; if (!d) return; deco = d; $('#decos').querySelectorAll('button').forEach(b => b.classList.toggle('on', b.dataset.deco === d)); };
  $('#prompts').onclick = e => {
    if (e.target.tagName !== 'BUTTON') return;
    const ta = $('#ltBody'); ta.value = (ta.value ? ta.value.replace(/\s*$/, '\n') : '') + e.target.textContent; ta.focus();
    ta.setSelectionRange(ta.value.length, ta.value.length);
  };
  $('#ltBody').oninput = e => store.set('mn.draft', e.target.value);
  $('#ltForm').onsubmit = async e => {
    e.preventDefault();
    const to = e.target.to.value, body = $('#ltBody').value.trim();
    if (!body) { $('#lterr').textContent = ERR.empty; return; }
    const b = e.target.querySelector('[type=submit]'); b.disabled = true;
    try {
      const r = await rpc('mn_send', { p_token: S.token, p_kind: to, p_body: body, p_letter: true, p_deco: deco, p_sealed: $('#ltSeal').checked });
      notify(r.id);
      store.set('mn.draft', null);
      closeSheet(); toast('편지를 보냈어요.');
      S.letterSeg = 'out';
      if (S.tab === 'letters') renderLetters(); else loadLetters();
    } catch (er) { $('#lterr').textContent = errText(er); b.disabled = false; }
  };
}

/* ===== 공개 ===== */
function renderReveal() {
  const st = S.st, dd = dday(st), host = st.me.is_host;
  if (!st.game.started) { $('#main').innerHTML = `<section class="card"><h2>아직 시작 전이에요</h2><p class="label">방장이 마니또를 시작하고, 나중에 공개 버튼을 누르면 이 화면에 모두의 짝이 나와요.</p></section>`; return; }
  if (!st.game.revealed) {
    $('#main').innerHTML = `<section class="card">
      <p class="label">${st.game.reveal_date ? '공개 예정일 ' + korDate(st.game.reveal_date) : '공개 예정일이 정해지지 않았어요'}</p>
      ${dd != null ? `<p class="count">${dd > 0 ? 'D-' + dd : '곧!'}</p>` : ''}
      <p>방장${st.game.host ? '(' + esc(st.game.host) + ')' : ''}이 공개 버튼을 누르면 이 화면에 모든 짝이 나타나고, 익명 단체방의 이름표가 풀리고, 봉인 편지가 열려요. 날짜가 돼도 저절로 열리지 않아요.</p>
      <p class="label">지금 ${st.game.members}명이 가입했어요.${st.me.guess ? ` 내 추측: ${esc(st.me.guess)}` : ''}</p>
      ${(st.roster || []).length ? `<div class="prompts" style="margin-top:12px">${st.roster.map(r => `<span class="chip ${r.joined ? 'hot' : ''}">${esc(r.name)}${r.joined ? '' : ' (아직)'}</span>`).join('')}</div>` : ''}
    </section>
    ${host ? `<section class="card"><h2>방장 공개 버튼</h2>
      <p class="label">모두 모였을 때 누르세요. 누르는 순간 모두에게 알림이 가요.</p>
      <div class="row"><button class="btn wide" type="button" id="revealBtn">지금 마니또 공개하기</button></div></section>` : ''}`;
    const b = $('#revealBtn');
    if (b) b.onclick = async () => {
      if (!b.dataset.armed) { b.dataset.armed = 1; b.textContent = '한 번 더 누르면 모두에게 공개돼요'; setTimeout(() => { if (b.isConnected) { delete b.dataset.armed; b.textContent = '지금 마니또 공개하기'; } }, 4000); return; }
      b.disabled = true;
      try {
        await rpc('mn_reveal', { p_token: S.token, p_on: true });
        fetch(`${SB}/functions/v1/mn-notify`, { method: 'POST', headers: { apikey: KEY, 'Content-Type': 'application/json' }, body: JSON.stringify({ token: S.token, reveal: true }) }).catch(() => {});
        await refreshState(); render(); toast('마니또를 공개했어요!');
      } catch (er) { toast(errText(er)); b.disabled = false; }
    };
    return;
  }
  const pairs = st.pairs || [];
  const angelOf = name => (pairs.find(p => p.target === name) || {}).giver;
  $('#main').innerHTML = `<section class="card slip">
      <p class="label">나를 몰래 챙겨 준 사람은</p>
      <p class="name">${esc(st.angel.name || '아직 가입하지 않은 친구')}</p>
      ${st.me.guess ? `<p class="wish">${st.me.guess === st.angel.name ? '맞혔어요! 눈치가 대단해요.' : `${esc(st.me.guess)}님으로 찍었는데, 아쉽게 빗나갔어요.`}</p>` : ''}
    </section>
    <section class="card"><h2>모두의 짝</h2>
      <ul class="pairs">${pairs.map(p => `<li><b>${esc(p.giver)}</b><span class="arrow">→</span><b>${esc(p.target)}</b>
        <small>단체방 이름: 익명의 ${esc(p.alias)}${p.guess ? ` · 추측 ${p.guess === angelOf(p.giver) ? '성공' : '실패'}` : ''}</small></li>`).join('')}</ul>
    </section>
    ${host ? `<button class="link" type="button" id="hideBtn">실수로 눌렀다면: 다시 숨기기</button>` : ''}`;
  const h = $('#hideBtn');
  if (h) h.onclick = async () => {
    if (!h.dataset.armed) { h.dataset.armed = 1; h.textContent = '한 번 더 누르면 다시 비밀이 돼요'; return; }
    try { await rpc('mn_reveal', { p_token: S.token, p_on: false }); await refreshState(); render(); toast('다시 숨겼어요.'); }
    catch (er) { toast(errText(er)); }
  };
}

/* ===== 시트 ===== */
function openSheet(html) {
  $('#sheet').innerHTML = `<button class="icon-btn x" type="button" id="sheetX" aria-label="닫기"><svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6 6 18"/></svg></button><div class="grab"></div>${html}`;
  $('#sheetWrap').hidden = false; document.body.style.overflow = 'hidden';
  $('#sheetX').onclick = closeSheet;
}
function closeSheet() { $('#sheetWrap').hidden = true; if (chat.hidden) document.body.style.overflow = ''; }
$('#sheetWrap').addEventListener('click', e => { if (e.target.id === 'sheetWrap') closeSheet(); });

$('#openSettings').onclick = () => {
  const st = S.st; if (!st) return;
  const on = pushOK() && Notification.permission === 'granted' && store.get('mn.pushOn');
  openSheet(`<h2>설정</h2>
    <p class="label">아이디: ${esc(st.me.username)} · 단체방 이름: 익명의 ${esc(st.me.alias)}</p>
    <div style="display:grid;gap:10px;margin-top:16px">
      <button class="btn soft wide" type="button" id="sNotify">${on ? '알림이 켜져 있어요' : '알림 켜기'}</button>
      <button class="btn ghost wide" type="button" id="sHome">홈 화면에 추가하는 법</button>
      <button class="btn ghost wide" type="button" id="sDraw">새 마니또 방 만들기 (새 아이디로)</button>
      <button class="btn ghost wide" type="button" id="sOut">로그아웃</button>
    </div>`);
  $('#sNotify').onclick = () => on ? toast('이미 켜져 있어요.') : (pushOK() ? enablePush() : openNotifySheet());
  $('#sHome').onclick = () => openInstallSheet();
  $('#sDraw').onclick = () => { closeSheet(); $('#app').hidden = true; showCreate(); };
  $('#sOut').onclick = () => signOut(false);
};

function openNotifySheet(welcome) {
  const st = S.st;
  const ios = isIOS(), stand = isStandalone();
  openSheet(`<h2>${welcome ? `${esc(st.me.name)}님, 환영해요!` : '알림 받는 법'}</h2>
    ${welcome ? `<p>이제 언제든 아이디로 들어올 수 있어요. 새 메시지와 편지가 오면 카톡처럼 알림을 받도록 설정해 두세요.</p>` : ''}
    ${(ios || isAndroid()) && !stand ? `<p>${ios ? '아이폰은 홈 화면에 추가한 앱에서만 알림을 받을 수 있어요.' : '홈 화면에 앱으로 추가하면 더 편해요.'}</p><button class="btn wide" type="button" id="nHow">홈 화면에 추가하는 법</button>`
      : pushOK() ? `<p>아래 버튼을 누르고 '허용'을 고르면 돼요.</p><button class="btn wide" type="button" id="nOn">알림 켜기</button>`
      : `<p>이 브라우저에서는 알림을 받을 수 없어요. 크롬이나 사파리(홈 화면 앱)로 열어 주세요.</p>`}
    <button class="btn ghost wide" type="button" id="nLater" style="margin-top:10px">${welcome ? '시작하기' : '닫기'}</button>`);
  const b = $('#nOn'); if (b) b.onclick = () => enablePush();
  const hw = $('#nHow'); if (hw) hw.onclick = () => openInstallSheet();
  $('#nLater').onclick = closeSheet;
}

/* ===== 푸시 ===== */
function b64u(s) {
  const p = '='.repeat((4 - s.length % 4) % 4);
  const raw = atob((s + p).replace(/-/g, '+').replace(/_/g, '/'));
  return Uint8Array.from(raw, c => c.charCodeAt(0));
}
async function swReg() {
  if (!('serviceWorker' in navigator)) return null;
  try { return await navigator.serviceWorker.register('sw.js'); } catch (e) { return null; }
}
async function saveSub(sub) {
  const j = sub.toJSON();
  await rpc('mn_push_save', { p_token: S.token, p_endpoint: j.endpoint, p_p256dh: j.keys.p256dh, p_auth: j.keys.auth });
}
async function enablePush() {
  if (!pushOK()) { openNotifySheet(); return; }
  try {
    const perm = await Notification.requestPermission();
    if (perm !== 'granted') { toast('알림을 허용하지 않았어요. 설정에서 바꿀 수 있어요.'); return; }
    const reg = await swReg(); await navigator.serviceWorker.ready;
    let sub = await reg.pushManager.getSubscription();
    if (!sub) sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64u(VAPID) });
    await saveSub(sub);
    store.set('mn.pushOn', 1);
    closeSheet(); toast('알림을 켰어요. 새 메시지와 편지가 오면 알려 드려요.');
    if (S.tab === 'home') renderHome();
  } catch (e) { toast('알림을 켜지 못했어요. 홈 화면 앱에서 다시 해 주세요.'); }
}
async function syncPush() {
  const reg = await swReg();
  if (!reg || !pushOK() || Notification.permission !== 'granted') return;
  try { const sub = await reg.pushManager.getSubscription(); if (sub) { await saveSub(sub); store.set('mn.pushOn', 1); } } catch (e) {}
}
if ('serviceWorker' in navigator) navigator.serviceWorker.addEventListener('message', e => { if (e.data && e.data.open) go(e.data.open); });

/* ===== 주소(#)로 바로 가기 ===== */
function go(h) {
  if (!S.st) return;
  if (h.startsWith('#chat-')) { const k = h.slice(6); if (ROOM[k]) { closeSheet(); openChat(k); } }
  else if (h === '#letters') { closeChat(); S.tab = 'letters'; render(); }
  else if (h === '#home') { closeChat(); closeSheet(); S.tab = 'home'; render(); }
  else if (h === '#reveal') { closeChat(); closeSheet(); S.tab = 'reveal'; render(); }
}
function routeHash() { const h = location.hash; if (h.startsWith('#chat-') || h === '#letters' || h === '#reveal' || h === '#home') go(h); }

/* ===== 주기적으로 새 소식 확인 ===== */
setInterval(() => {
  if (!S.token || !S.st || document.hidden) return;
  if (S.chat) loadChat(false);
  else if (Date.now() - S.lastState > (S.st.game.started ? 12000 : 6000)) {
    const sig = st => st ? [st.game.started, st.game.revealed, (st.roster || []).filter(r => r.joined).length].join() : '';
    const before = sig(S.st);
    refreshState().then(() => {
      if (S.tab === 'chats') renderChats();
      else if (sig(S.st) !== before && document.activeElement?.tagName !== 'TEXTAREA') render();
    });
  }
}, 2500);
document.addEventListener('visibilitychange', () => {
  if (document.hidden || !S.token || !S.st) return;
  if (S.chat) loadChat(false);
  refreshState().then(() => { if (!S.chat && (S.tab === 'chats' || S.tab === 'reveal')) render(); if (S.tab === 'letters') loadLetters(); });
});

/* ===== 시작 ===== */
(function start() {
  const tok = decode(location.hash);
  if (tok) {
    if (S.token) { toast('이미 로그인되어 있어요. 다른 쪽지로 가입하려면 로그아웃해 주세요.'); history.replaceState(null, '', location.pathname); enterApp(); return; }
    showJoin(location.hash); return;
  }
  if (S.token) enterApp(); else showLanding();
})();
}
