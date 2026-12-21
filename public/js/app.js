const API = '';
let TOKEN = localStorage.getItem('token') || '';
let USER = null;
let socket = null;

// Safely parse USER from localStorage
try {
  const stored = localStorage.getItem('user');
  if (stored) {
    USER = JSON.parse(stored);
    // Validate USER has required fields
    if (!USER || !USER.id || !USER.username) USER = null;
  }
} catch (e) {
  console.error('Failed to parse user from localStorage:', e);
  USER = null;
}

function api(path, opts = {}) {
  opts.headers = opts.headers || {};
  if (TOKEN) opts.headers['Authorization'] = 'Bearer ' + TOKEN;
  if (opts.body && typeof opts.body === 'object' && !(opts.body instanceof FormData)) {
    opts.headers['Content-Type'] = 'application/json';
    opts.body = JSON.stringify(opts.body);
  }
  return fetch(API + path, opts).then(r => r.json()).catch(e => {
    console.error('API error:', path, e);
    return { error: e.message };
  });
}

function toast(m) {
  let t = document.getElementById('toast');
  if (!t) {
    t = document.createElement('div');
    t.id = 'toast';
    t.className = 'toast';
    document.body.appendChild(t);
  }
  t.textContent = m;
  t.classList.add('show');
  setTimeout(() => t.classList.remove('show'), 2200);
}

function requireAuth() {
  if (!TOKEN || !USER) {
    location.href = '/login.html';
    return false;
  }
  return true;
}

function isAdmin() {
  return USER && ['master_admin', 'admin', 'co_admin'].includes(USER.role);
}

function isMaster() {
  return USER && USER.role === 'master_admin';
}

function renderHeader() {
  const navRight = document.querySelector('.nav-right');
  if (!navRight) {
    console.warn('nav-right not found, retrying...');
    setTimeout(renderHeader, 500);
    return;
  }

  const adminLink = isAdmin() ? `<a href="/admin.html">🛡️ Admin Panel</a>` : '';

  if (USER && USER.username) {
    navRight.innerHTML = `
      <div class="user-menu" id="userMenu">
        <div class="avatar" style="cursor:pointer" onclick="document.getElementById('userMenu').classList.toggle('open')"></div>
        <div class="drop">
          ${adminLink}
          <a href="/assets.html">💼 Account Assets</a>
          <a href="/deposit.html">💰 Deposit</a>
          <a href="/futures.html">📊 Futures</a>
          <a onclick="logout()">🚪 Logout</a>
        </div>
      </div>
      <span>${USER.username} <small style="color:#888;font-size:11px">(${USER.role || 'user'})</small></span>`;
  } else {
    navRight.innerHTML = `
      <a href="/login.html" style="font-weight:600">Login</a>
      <a href="/login.html?mode=register" style="background:#111;color:#f7d718;padding:8px 18px;border-radius:20px;font-weight:600">Register</a>`;
  }
}
      <div class="user-menu" id="userMenu">
        <div class="avatar" style="cursor:pointer" onclick="document.getElementById('userMenu').classList.toggle('open')"></div>
        <div class="drop">
          ${adminLink}
          <a href="/assets.html">💼 Account Assets</a>
          <a href="/deposit.html">💰 Deposit</a>
          <a href="/futures.html">📊 Futures</a>
          <a onclick="logout()">🚪 Logout</a>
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
  localStorage.removeItem('token');
  localStorage.removeItem('user');
  TOKEN = '';
  USER = null;
  location.href = '/login.html';
}

async function refreshUser() {
  if (!TOKEN) return;
  try {
    const u = await api('/api/me');
    if (u && u.id) {
      USER = u;
      localStorage.setItem('user', JSON.stringify(u));
    } else {
      // Token invalid, clear it
      TOKEN = '';
      USER = null;
      localStorage.removeItem('token');
      localStorage.removeItem('user');
    }
  } catch (e) {
    console.error('Failed to refresh user:', e);
    TOKEN = '';
    USER = null;
    localStorage.removeItem('token');
    localStorage.removeItem('user');
  }
}

function initSocket() {
  if (socket || !TOKEN) return;
  try {
    socket = io(API, { auth: { token: TOKEN } });
    socket.on('connect', () => console.log('🔌 Socket connected'));
    socket.on('connect_error', (e) => console.error('Socket error:', e.message));
    socket.on('chat:message', (msg) => {
      appendChatMessage(msg);
      const panel = document.getElementById('chatPanel');
      if (panel && panel.style.display !== 'flex') {
        unread++;
        const b = document.getElementById('chatBadge');
        if (b) { b.textContent = unread; b.style.display = 'block'; }
      }
    });
    socket.on('chat:deleted', ({ id }) => {
      const el = document.querySelector(`[data-msgid="${id}"]`);
      if (el) el.remove();
    });
    socket.on('welcome', (data) => console.log('Welcome', data.username));
  } catch (e) {
    console.error('Socket init failed:', e);
  }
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
  const p = document.getElementById('chatPanel');
  if (!p) return;
  const opening = p.style.display !== 'flex';
  p.style.display = opening ? 'flex' : 'none';
  if (opening) {
    const badge = document.getElementById('chatBadge');
    if (badge) badge.style.display = 'none';
    unread = 0;
    setTimeout(() => {
      const b = document.getElementById('chatMessages');
      if (b) b.scrollTop = b.scrollHeight;
    }, 50);
  }
}

let unread = 0;

async function loadChatHistory() {
  const msgs = await api('/api/chat?since=1970-01-01');
  const box = document.getElementById('chatMessages');
  if (!box || !Array.isArray(msgs)) return;
  box.innerHTML = '';
  msgs.forEach(m => appendChatMessage(m, false));
  box.scrollTop = box.scrollHeight;
}

function appendChatMessage(m, scroll = true) {
  const box = document.getElementById('chatMessages');
  if (!box) return;
  if (box.querySelector(`[data-msgid="${m.id}"]`)) return;
  const mine = m.user_id === USER?.id;
  const admin = m.is_admin;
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
  const msg = inp.value.trim();
  if (!msg) return;
  if (socket) socket.emit('chat:send', msg);
  inp.value = '';
}

function delChat(id) {
  if (socket) socket.emit('chat:delete', id);
}

function escapeHtml(s) {
  return String(s || '').replace(/[&<>"']/g, c => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  }[c]));
}

document.addEventListener('DOMContentLoaded', () => {
  renderHeader();
  refreshUser().then(() => {
    renderHeader(); // Re-render after user is loaded
    if (TOKEN && USER) {
      initSocket();
      initChatWidget();
    }
  });
});