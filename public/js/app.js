const API = '';
let TOKEN = localStorage.getItem('token') || '';
let USER = null;
let socket = null;
let unread = 0;

try {
  const stored = localStorage.getItem('user');
  if (stored) { USER = JSON.parse(stored); if (!USER || !USER.id || !USER.username) USER = null; }
} catch (e) { USER = null; }

/* ============ HELPERS ============ */
function api(path, opts = {}) {
  opts.headers = opts.headers || {};
  if (TOKEN) opts.headers['Authorization'] = 'Bearer ' + TOKEN;
  if (opts.body && typeof opts.body === 'object' && !(opts.body instanceof FormData)) {
    opts.headers['Content-Type'] = 'application/json';
    opts.body = JSON.stringify(opts.body);
  }
  return fetch(API + path, opts).then(r => r.json()).catch(e => ({ error: e.message }));
}

function toast(m) {
  let t = document.getElementById('toast');
  if (!t) { t = document.createElement('div'); t.id = 'toast'; t.className = 'toast'; document.body.appendChild(t); }
  t.textContent = m; t.classList.add('show');
  setTimeout(() => t.classList.remove('show'), 2200);
}

function requireAuth() { if (!TOKEN || !USER) { location.href = '/login.html'; return false; } return true; }
function isAdmin() { return USER && ['master_admin','admin','co_admin'].includes(USER.role); }
function isMaster() { return USER && USER.role === 'master_admin'; }
function escapeHtml(s) { return String(s || '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c])); }

/* ============ NAV BUILDER ============ */
const NAV_MENU = {
  contract: [
    { href:'/home.html',           icon:'icon-fx',    glyph:'🏠', title:'Home',            desc:'Return to landing page' },
    { href:'/trade.html?cat=forex',  icon:'icon-fx',    glyph:'💲', title:'FX',              desc:'Started the blockchain revolution with scarcity and store of value.' },
    { href:'/trade.html?cat=metal',  icon:'icon-metal', glyph:'🥇', title:'Precious Metals', desc:'Started the blockchain revolution with scarcity and store of value.' },
    { href:'/trade.html?cat=oil',    icon:'icon-energy',glyph:'🛢️', title:'Energy',          desc:'High growth potential, the premier destination for capital appreciation.' },
    { href:'/trade.html?cat=stock',  icon:'icon-stock', glyph:'🇺🇸', title:'US Stocks',       desc:'High growth potential, the preferred place for capital appreciation.' },
    { href:'/trade.html?cat=crypto', icon:'icon-crypto',glyph:'₿', title:'Cryptocurrency',   desc:'High growth value, buy with confidence, no loss' },
    { href:'/trade.html?cat=index',  icon:'icon-index', glyph:'📊', title:'Indices',         desc:'Master the future trend of index market and start a new professional investment experience' },
  ],
  finance: [
    { href:'/subscription.html', icon:'icon-crypto', glyph:'📑', title:'Subscription', desc:'AI supercomputing selected wealth management products' },
  ],
  assets: [
    { href:'/deposit.html',                 icon:'icon-deposit',  glyph:'💰', title:'Deposit',        desc:'' },
    { href:'/withdraw.html',                icon:'icon-withdraw', glyph:'🏦', title:'Withdraw',       desc:'' },
    { href:'/assets.html',                  icon:'icon-assets',   glyph:'💼', title:'Account assets', desc:'' },
    { href:'/futures.html',                 icon:'icon-orders',   glyph:'📋', title:'Order List',     desc:'' },
  ],
};

function buildDropdown(items) {
  return '<div class="dropdown">' + items.map(i =>
    `<a href="${i.href}" class="dropdown-item">
       <div class="icon ${i.icon}">${i.glyph}</div>
       <div class="text"><b>${i.title}</b>${i.desc ? `<span>${i.desc}</span>` : ''}</div>
     </a>`).join('') + '</div>';
}

function renderNav() {
  const nav = document.querySelector('nav');
  if (!nav) return;
  nav.innerHTML =
    '<a href="/home.html">Market</a>' +
    `<div class="nav-item"><span class="nav-label">Contract Trading ▾</span>${buildDropdown(NAV_MENU.contract)}</div>` +
    `<div class="nav-item"><span class="nav-label">Finance ▾</span>${buildDropdown(NAV_MENU.finance)}</div>` +
    `<div class="nav-item"><span class="nav-label">Assets ▾</span>${buildDropdown(NAV_MENU.assets)}</div>`;
}

/* ============ HEADER (with profile dropdown) ============ */
function renderHeader() {
  const navRight = document.querySelector('.nav-right');
  if (!navRight) { setTimeout(renderHeader, 500); return; }
  const adminLink = isAdmin() ? `<a href="/admin.html">🛡️ Admin Panel</a>` : '';
  if (USER && USER.username) {
    navRight.innerHTML = `
      <div class="user-menu" id="userMenu">
        <div class="avatar" style="cursor:pointer" onclick="document.getElementById('userMenu').classList.toggle('open')"></div>
        <div class="drop" style="min-width:220px">
          ${adminLink}
          <a href="/profile.html#password">🔐 Change Password</a>
          <a href="/profile.html#trading">🛡️ Change Trading Password</a>
          <a href="/profile.html#personal">👤 Personal Information</a>
          <a href="/profile.html#identity">🪪 Identity Verification</a>
          <a href="/profile.html#payment">💳 Payment Methods</a>
          <a href="/assets.html">💼 Account Assets</a>
          <a href="/deposit.html">💰 Deposit</a>
          <a href="/futures.html">📊 Futures</a>
          <a onclick="logout()" style="border-top:1px solid #eee;margin-top:4px">🚪 Exit</a>
        </div>
      </div>
      <span>${USER.username} <small style="color:#888;font-size:11px">(${USER.role || 'user'})</small></span>`;
  } else {
    navRight.innerHTML = `
      <a href="/login.html" style="font-weight:600">Login</a>
      <a href="/login.html?mode=register" style="background:#111;color:#f7d718;padding:8px 18px;border-radius:20px;font-weight:600">Register</a>`;
  }
}

function logout() {
  if (socket) socket.disconnect();
  localStorage.removeItem('token'); localStorage.removeItem('user');
  TOKEN = ''; USER = null; location.href = '/login.html';
}

async function refreshUser() {
  if (!TOKEN) return;
  try {
    const u = await api('/api/me');
    if (u && u.id) {
      USER = u;
      localStorage.setItem('user', JSON.stringify(u));
      const fundsEl = document.getElementById('funds');
      if (fundsEl) fundsEl.textContent = '$' + Number(u.balance || 0).toFixed(2);
    } else {
      TOKEN = ''; USER = null;
      localStorage.removeItem('token'); localStorage.removeItem('user');
    }
  } catch (e) {
    TOKEN = ''; USER = null;
    localStorage.removeItem('token'); localStorage.removeItem('user');
  }
}

/* ============ WEBSOCKET CHAT ============ */
function initSocket() {
  if (socket || !TOKEN) return;
  socket = io(API, { auth: { token: TOKEN } });
  socket.on('connect', () => console.log('🔌 Socket connected'));
  socket.on('chat:message', (msg) => {
    appendChatMessage(msg);
    const panel = document.getElementById('chatPanel');
    if (panel && panel.style.display !== 'flex') {
      unread++;
      const b = document.getElementById('chatBadge');
      if (b) { b.textContent = unread; b.style.display = 'block'; }
    }
  });
  socket.on('chat:deleted', ({ id }) => { const el = document.querySelector(`[data-msgid="${id}"]`); if (el) el.remove(); });
}

function initChatWidget() {
  if (document.getElementById('chatWidget') || !USER) return;
  const widget = document.createElement('div');
  widget.id = 'chatWidget';
  widget.innerHTML = `
    <div class="chat-btn" onclick="toggleChat()">💬<span class="chat-badge" id="chatBadge" style="display:none">0</span></div>
    <div class="chat-panel" id="chatPanel">
      <div class="chat-header"><b>💬 Live Chat</b><span onclick="toggleChat()" style="cursor:pointer;font-size:20px">✕</span></div>
      <div class="chat-messages" id="chatMessages"></div>
      <div class="chat-input-row">
        <input id="chatInput" placeholder="Type a message..." onkeydown="if(event.key==='Enter')sendChat()">
        <button onclick="sendChat()">Send</button>
      </div>
    </div>`;
  document.body.appendChild(widget);
  loadChatHistory();
}

function toggleChat() {
  const p = document.getElementById('chatPanel'); if (!p) return;
  const opening = p.style.display !== 'flex';
  p.style.display = opening ? 'flex' : 'none';
  if (opening) {
    const badge = document.getElementById('chatBadge'); if (badge) badge.style.display = 'none';
    unread = 0;
    setTimeout(() => { const b = document.getElementById('chatMessages'); if (b) b.scrollTop = b.scrollHeight; }, 50);
  }
}

async function loadChatHistory() {
  const msgs = await api('/api/chat?since=1970-01-01');
  const box = document.getElementById('chatMessages');
  if (!box || !Array.isArray(msgs)) return;
  box.innerHTML = '';
  msgs.forEach(m => appendChatMessage(m, false));
  box.scrollTop = box.scrollHeight;
}

function appendChatMessage(m, scroll = true) {
  const box = document.getElementById('chatMessages'); if (!box) return;
  if (box.querySelector(`[data-msgid="${m.id}"]`)) return;
  const mine = m.user_id === USER?.id, admin = m.is_admin;
  const div = document.createElement('div');
  div.className = 'chat-msg ' + (mine ? 'mine' : '') + (admin ? 'admin' : '');
  div.setAttribute('data-msgid', m.id);
  div.innerHTML = `
    <div class="chat-meta"><b>${escapeHtml(m.username)}</b> ${admin ? '<span class="admin-tag">ADMIN</span>' : ''} <span>${new Date(m.created_at).toLocaleTimeString()}</span></div>
    <div class="chat-text">${escapeHtml(m.message)}</div>
    ${isAdmin() ? `<button class="chat-del" onclick="delChat(${m.id})">🗑</button>` : ''}`;
  box.appendChild(div);
  if (scroll) box.scrollTop = box.scrollHeight;
}

function sendChat() {
  if (!requireAuth()) return;
  const inp = document.getElementById('chatInput');
  const msg = inp.value.trim(); if (!msg) return;
  if (socket) socket.emit('chat:send', msg);
  inp.value = '';
}

function delChat(id) { if (socket) socket.emit('chat:delete', id); }

async function promoteUser(id, role) {
  if (!isMaster()) return toast('Only master_admin can promote users');
  const r = await api('/api/admin/promote/' + id, { method: 'PUT', body: { role } });
  if (r.error) return toast(r.error);
  toast(`User promoted to ${role}`);
  if (typeof loadAll === 'function') loadAll();
}

/* ============ BOOT ============ */
document.addEventListener('DOMContentLoaded', () => {
  renderNav();
  renderHeader();
  refreshUser().then(() => {
    renderHeader();
    if (TOKEN && USER) { initSocket(); initChatWidget(); }
  });
});