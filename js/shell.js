// ═══════════════════════════════════════════
// SHELL.JS — shared by every public page
// Header · mobile menu · toast · modals · notification panel · helpers · analytics
// ═══════════════════════════════════════════
'use strict';

/* ── tiny helpers ─────────────────────────── */
const $id = (id) => document.getElementById(id);
function esc(s) {
  return String(s == null ? '' : s)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}
// For values placed inside inline handlers, e.g. onclick="go('${jsq(x)}')" — safe against quotes/HTML
function jsq(s) { return encodeURIComponent(String(s == null ? '' : s)).replace(/'/g, '%27'); }
function unjsq(s) { try { return decodeURIComponent(s); } catch { return s; } }
function fmtINR(n) { return '₹' + Number(n || 0).toLocaleString('en-IN'); }
function debounce(fn, ms = 200) { let t; return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); }; }
function safeImg(src) {
  // product images may be "uploads/Name with spaces.jpeg" or a data: URI
  if (!src) return '';
  if (/^(data:|https?:|blob:)/i.test(src)) return src;
  return encodeURI(src).replace(/#/g, '%23');
}
async function copyText(text) {
  try { await navigator.clipboard.writeText(text); return true; }
  catch {
    try {
      const t = document.createElement('textarea'); t.value = text; t.style.cssText = 'position:fixed;opacity:0';
      document.body.appendChild(t); t.select(); const ok = document.execCommand('copy'); t.remove(); return ok;
    } catch { return false; }
  }
}
function normPhone(v) {
  let d = String(v || '').replace(/\D/g, '');
  if (d.length === 12 && d.startsWith('91')) d = d.slice(2);
  if (d.length === 11 && d.startsWith('0')) d = d.slice(1);
  return d;
}
const validPhone = (d) => /^[6-9]\d{9}$/.test(d);
const validEmail = (e) => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(e);

/* ── toast ────────────────────────────────── */
let _toastTimer;
function showToast(msg, type = 'success') {
  const t = $id('toast'); if (!t) return;
  t.textContent = msg;
  t.className = 'toast show ' + (type === 'error' ? 'error' : type === 'info' ? 'info' : '');
  clearTimeout(_toastTimer);
  _toastTimer = setTimeout(() => t.classList.remove('show'), 3000);
}

/* ── image compression (avatars, review photos, product photos) ── */
function compressImage(file, { max = 900, quality = 0.82 } = {}) {
  return new Promise((resolve, reject) => {
    if (!file || !/^image\//.test(file.type)) return reject(new Error('Not an image'));
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      let { width: w, height: h } = img;
      const k = Math.min(1, max / Math.max(w, h));
      w = Math.round(w * k); h = Math.round(h * k);
      const c = document.createElement('canvas'); c.width = w; c.height = h;
      const ctx = c.getContext('2d');
      ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, w, h);
      ctx.drawImage(img, 0, 0, w, h);
      URL.revokeObjectURL(url);
      resolve(c.toDataURL('image/jpeg', quality));
    };
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('Could not read image')); };
    img.src = url;
  });
}

/* ── layers: scroll-lock, Esc, backdrop click ─ */
const LAYER_SEL = '.modal-overlay.show, .drawer.show, .mobile-menu.open, .notif-panel.open, .story-viewer.open';
function syncScrollLock() { document.body.classList.toggle('no-scroll', !!document.querySelector(LAYER_SEL)); }
function closeTopLayer() {
  const layers = [...document.querySelectorAll(LAYER_SEL)];
  if (!layers.length) return false;
  const top = layers.sort((a, b) => (+getComputedStyle(b).zIndex || 0) - (+getComputedStyle(a).zIndex || 0))[0];
  if (top.classList.contains('mobile-menu')) closeMobileMenu();
  else if (top.classList.contains('notif-panel')) closeNotifPanel();
  else if (top.classList.contains('drawer')) { if (typeof closeCart === 'function') closeCart(); else top.classList.remove('show'); }
  else if (top.classList.contains('story-viewer')) { if (typeof closeStoryViewer === 'function') closeStoryViewer(); }
  else {
    top.classList.remove('show');
    if (!document.querySelector('.modal-overlay.show, .drawer.show')) $id('overlay')?.classList.remove('show');
  }
  syncScrollLock();
  return true;
}
function closeAll() {
  for (let i = 0; i < 12 && closeTopLayer(); i++) {}
  $id('overlay')?.classList.remove('show');
}
function initLayers() {
  new MutationObserver(syncScrollLock).observe(document.body, { subtree: true, attributes: true, attributeFilter: ['class'] });
  document.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape') return;
    $id('userMenu')?.classList.remove('open');
    closeTopLayer();
  });
  // tap on the dark backdrop closes a modal (except forms that opt out)
  document.addEventListener('click', (e) => {
    const t = e.target;
    if (t.classList && t.classList.contains('modal-overlay') && t.classList.contains('show') && !t.hasAttribute('data-nobackdrop')) {
      t.classList.remove('show');
      if (!document.querySelector('.modal-overlay.show, .drawer.show')) $id('overlay')?.classList.remove('show');
    }
    if (!t.closest || !t.closest('.user-wrap')) $id('userMenu')?.classList.remove('open');
  });
}

/* ── SVG icons ────────────────────────────── */
const ICON = {
  cart: '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 4h2.2l2.1 10.4a1.5 1.5 0 0 0 1.5 1.2h8.4a1.5 1.5 0 0 0 1.5-1.1L20.5 8H6.2"/><circle cx="9.5" cy="19.5" r="1.3"/><circle cx="17" cy="19.5" r="1.3"/></svg>',
  bell: '<svg width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 9a6 6 0 1 1 12 0c0 6 2.5 7.5 2.5 7.5h-17S6 15 6 9z"/><path d="M10 20a2 2 0 0 0 4 0"/></svg>',
  menu: '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M4 7h16M4 12h16M4 17h16"/></svg>',
};

/* ── header + mobile menu + notification panel ── */
const PAGE = () => document.body.dataset.page || 'home';
function renderShell() {
  const page = PAGE();
  const cls = (p) => (page === p ? ' active' : '');

  if (!$id('siteHeader')) {
    const h = document.createElement('header');
    h.id = 'siteHeader'; h.className = 'site-header';
    document.body.prepend(h);
  }
  $id('siteHeader').innerHTML = `
    <div class="header-inner">
      <a class="logo" href="index.html" aria-label="Resin Aura By Priya Chakraborty — home">
        <span class="logo-gem" aria-hidden="true">◆</span><span class="logo-text">Resin <span>Aura By Priya Chakraborty</span></span>
      </a>
      <nav class="desktop-nav" aria-label="Main">
        <a class="nav-link${cls('home')}" href="index.html#shop">Shop</a>
        <a class="nav-link${cls('community')}" href="community.html">🌸 Community</a>
        <a class="nav-link${cls('games')}" href="games.html">🎮 Games</a>
      </nav>
      <div class="header-actions">
        <button class="icon-btn hide-mobile" id="notifBellBtn" onclick="openNotifPanel()" aria-label="Notifications" style="display:none">${ICON.bell}<span class="notif-badge" id="notifBadge"></span></button>
        <div class="user-wrap hide-mobile">
          <button class="user-btn" id="userBtn" onclick="handleUserBtn(event)" aria-haspopup="true">Login</button>
          <div class="user-menu" id="userMenu" role="menu"></div>
        </div>
        <button class="icon-btn cart-btn" id="cartBtn" onclick="openCartAnywhere()" aria-label="Open cart">${ICON.cart}<span class="cart-badge" id="cartBadge">0</span></button>
        <button class="hamburger-btn" id="menuBtn" onclick="openMobileMenu()" aria-label="Open menu" aria-expanded="false">${ICON.menu}<span class="menu-dot" id="menuDot"></span></button>
      </div>
    </div>`;

  if (!$id('mobileMenu')) {
    const wrap = document.createElement('div');
    wrap.innerHTML = `
      <div class="mobile-menu-overlay" id="mobileOverlay" onclick="closeMobileMenu()"></div>
      <aside class="mobile-menu" id="mobileMenu" aria-hidden="true" aria-label="Menu">
        <div class="mobile-menu-header">
          <span class="mobile-menu-title">Menu</span>
          <button class="mobile-menu-close" onclick="closeMobileMenu()" aria-label="Close menu">✕</button>
        </div>
        <div class="mobile-menu-body" id="mobileMenuBody"></div>
      </aside>

      <div class="notif-overlay" id="notifOverlay" onclick="closeNotifPanel()"></div>
      <aside class="notif-panel" id="notifPanel" aria-label="Notifications">
        <div class="notif-panel-header">
          <h3>🔔 Notifications</h3>
          <div style="display:flex;gap:8px;align-items:center">
            <button class="notif-mark-all" onclick="markAllReadBtn()">Mark all read</button>
            <button class="notif-close" onclick="closeNotifPanel()" aria-label="Close">✕</button>
          </div>
        </div>
        <div id="notifList"></div>
      </aside>

      <div class="modal-overlay" id="authModal" role="dialog" aria-modal="true" aria-label="Login or register">
        <div class="modal-box auth-box">
          <div class="modal-head"><h2>Welcome 👋</h2><button class="btn-close" onclick="closeAuth()" aria-label="Close">×</button></div>
          <div class="auth-tabs">
            <button class="auth-tab active" id="tabLogin" onclick="switchTab('login')">Login</button>
            <button class="auth-tab" id="tabRegister" onclick="switchTab('register')">Register</button>
          </div>
          <div id="authContent"></div>
        </div>
      </div>
      ${$id('overlay') ? '' : '<div class="overlay" id="overlay" onclick="closeAll()"></div>'}
      ${$id('toast') ? '' : '<div class="toast" id="toast" role="status" aria-live="polite"></div>'}`;
    while (wrap.firstChild) document.body.appendChild(wrap.firstChild);
  }
  renderMobileMenu();
  updateCartBadge();
  updateUserBtn();
}

function renderMobileMenu() {
  const s = getSession(); const page = PAGE();
  const item = (href, icon, label, extra = '') => `<a class="mobile-menu-item" href="${href}" onclick="closeMobileMenu()"><span class="mi-icon">${icon}</span><span class="mi-label">${label}</span>${extra}</a>`;
  const btn = (fn, icon, label, extra = '') => `<button class="mobile-menu-item" onclick="closeMobileMenu();${fn}"><span class="mi-icon">${icon}</span><span class="mi-label">${label}</span>${extra}</button>`;
  $id('mobileMenuBody').innerHTML = `
    ${s ? `<div class="mm-user"><div class="mm-avatar">${s.avatar ? `<img src="${esc(s.avatar)}" alt="">` : esc((s.name || '?')[0].toUpperCase())}</div><div><div class="mm-name">${esc(s.name)}</div><div class="mm-mail">${esc(s.email)}</div></div></div>` : ''}
    ${item('index.html#shop', '🛍', 'Shop')}
    ${item('community.html', '🌸', 'Community')}
    ${item('games.html', '🎮', 'Games & offers')}
    ${s ? btn('openNotifPanel()', '🔔', 'Notifications', '<span class="mi-badge" id="mobileNotifBadge" style="display:none">0</span>') : ''}
    ${s ? btn('openMyOrders()', '📦', 'My orders') : ''}
    ${s ? btn('openAccount()', '⚙️', 'Account & settings') : ''}
    ${s ? btn('doLogout()', '🚪', 'Logout') : btn('openAuth()', '👤', 'Login / Register')}
    <a class="mobile-menu-item" href="https://wa.me/919330392779?text=${encodeURIComponent('Hi Priya! I have a question about Resin Aura.')}" target="_blank" rel="noopener"><span class="mi-icon">💬</span><span class="mi-label">Chat on WhatsApp</span></a>`;
  // re-apply unread count if we have one
  if (typeof _unreadCount === 'number') applyUnread(_unreadCount);
}

function openMobileMenu() {
  renderMobileMenu();
  $id('mobileMenu').classList.add('open'); $id('mobileMenu').setAttribute('aria-hidden', 'false');
  $id('mobileOverlay').classList.add('open'); $id('menuBtn')?.setAttribute('aria-expanded', 'true');
}
function closeMobileMenu() {
  $id('mobileMenu')?.classList.remove('open'); $id('mobileMenu')?.setAttribute('aria-hidden', 'true');
  $id('mobileOverlay')?.classList.remove('open'); $id('menuBtn')?.setAttribute('aria-expanded', 'false');
}

/* ── cart badge / cart from any page ── */
function updateCartBadge() {
  const n = getCart().reduce((s, c) => s + (c.qty || 0), 0);
  const b = $id('cartBadge'); if (!b) return;
  b.textContent = n > 99 ? '99+' : n; b.classList.toggle('empty', n === 0);
  b.classList.add('pop'); setTimeout(() => b.classList.remove('pop'), 300);
}
function openCartAnywhere() {
  if (typeof openCart === 'function') openCart();
  else location.href = 'index.html?open=cart';
}

/* ── user button / menu ── */
function updateUserBtn() {
  const s = getSession(); const btn = $id('userBtn');
  if (btn) btn.textContent = s ? '👤 ' + (s.name || 'Me').split(' ')[0] : 'Login';
  const bell = $id('notifBellBtn'); if (bell) bell.style.display = s ? '' : 'none';
  const menu = $id('userMenu');
  if (menu) menu.innerHTML = s ? `
      <div class="um-head"><strong>${esc(s.name)}</strong><span>${esc(s.email)}</span></div>
      <button role="menuitem" onclick="openMyOrders()">📦 My orders</button>
      <button role="menuitem" onclick="openAccount()">⚙️ Account &amp; settings</button>
      <button role="menuitem" onclick="openMyCommunity()">🌸 My community profile</button>
      <button role="menuitem" onclick="openNotifPanel()">🔔 Notifications</button>
      <button role="menuitem" class="danger" onclick="doLogout()">🚪 Logout</button>` : '';
  if ($id('mobileMenuBody')) renderMobileMenu();
}
function handleUserBtn(ev) {
  ev && ev.stopPropagation();
  if (getSession()) $id('userMenu').classList.toggle('open');
  else openAuth();
}
function openMyOrders() {
  $id('userMenu')?.classList.remove('open');
  if (typeof openTracking === 'function') openTracking(); else location.href = 'index.html?open=orders';
}
function openAccount() {
  $id('userMenu')?.classList.remove('open');
  if (typeof openProfileModal === 'function') openProfileModal(); else location.href = 'index.html?open=account';
}
function openMyCommunity() {
  $id('userMenu')?.classList.remove('open');
  if (typeof openMyProfile === 'function') openMyProfile(); else location.href = 'community.html?me=1';
}

/* ── notification unread badge (shared) ── */
let _unreadCount = null;
function applyUnread(n) {
  _unreadCount = n;
  const b = $id('notifBadge'); if (b) { b.textContent = n > 9 ? '9+' : (n || ''); b.style.display = n ? 'flex' : 'none'; }
  const m = $id('mobileNotifBadge'); if (m) { m.textContent = n; m.style.display = n ? 'inline-block' : 'none'; }
  $id('menuDot')?.classList.toggle('on', n > 0);
}

/* ── store settings (announcement, payments…) cached 5 min ── */
const SETTING_KEYS = ['store_announcement', 'pay_upi_id', 'pay_upi_name', 'pay_methods', 'pay_bank', 'pay_cod_note', 'store_wa', 'quiz_coupon'];
async function getStoreSettings(force = false) {
  const CK = 'ra_settings_v1';
  if (!force) {
    try { const c = JSON.parse(sessionStorage.getItem(CK)); if (c && Date.now() - c.ts < 5 * 60 * 1000) return c.data; } catch {}
  }
  let data = {};
  try { data = await DB.getSettings(SETTING_KEYS); } catch (e) { console.warn('settings load failed', e); }
  try { sessionStorage.setItem(CK, JSON.stringify({ ts: Date.now(), data })); } catch {}
  return data;
}
function payMethods(settings) {
  const def = { upi: true, cod: true, bank: false };
  try { return { ...def, ...JSON.parse(settings.pay_methods || '{}') }; } catch { return def; }
}

/* ── anonymous visit tracking (so you can SEE where visitors come from) ── */
function visitorId() {
  try {
    let v = localStorage.getItem('ra_vid');
    if (!v) { v = (crypto.randomUUID ? crypto.randomUUID() : String(Date.now()) + Math.random().toString(16).slice(2)).slice(0, 36); localStorage.setItem('ra_vid', v); }
    return v;
  } catch { return 'anon'; }
}
function trafficSource() {
  const q = new URLSearchParams(location.search);
  const utm = q.get('utm_source') || q.get('ref') || q.get('src');
  if (utm) return utm.toLowerCase().slice(0, 30);
  let host = '';
  try { host = new URL(document.referrer).hostname.replace(/^www\./, ''); } catch {}
  if (!host || host === location.hostname) return 'direct';
  if (/google\./.test(host)) return 'google';
  if (/bing\.|duckduckgo|yahoo\./.test(host)) return 'search';
  if (/instagram\.|l\.instagram/.test(host)) return 'instagram';
  if (/facebook\.|fb\.|l\.facebook|lm\.facebook/.test(host)) return 'facebook';
  if (/whatsapp\./.test(host)) return 'whatsapp';
  if (/t\.co|twitter|x\.com/.test(host)) return 'twitter';
  return host.slice(0, 30);
}
function trackEvent(kind, ref) {
  try {
    if (getAdminSess() || navigator.webdriver || /[?&]notrack/.test(location.search)) return;
    const ua = navigator.userAgent || '';
    DB.track({
      kind, ref: ref == null ? null : String(ref).slice(0, 60),
      path: (location.pathname.split('/').pop() || 'index.html'),
      visitor: visitorId(), source: trafficSource(),
      device: /Mobi|Android|iPhone/i.test(ua) ? 'mobile' : 'desktop',
    }).catch(() => {});
  } catch {}
}

/* ── boot ── */
function bootShell() {
  initLayers();
  renderShell();
  if (typeof startNotifPolling === 'function' && getSession()) startNotifPolling();
  trackEvent('view');
}
if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', bootShell);
else bootShell();
