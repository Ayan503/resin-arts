'use strict';
/* ══════════════════════════════════════════════
   NOTIFICATIONS — shared by every page
   Types: like_post, comment_post, share_post,
          like_story, comment_story, new_product,
          offer, admin_news
══════════════════════════════════════════════ */

const NOTIF_COLS = 'id,type,actor_name,actor_email,ref_id,ref_type,message,is_read,created_at';
const NDB = {
  get:    (email, limit = 40) => sb(`notifications?select=${NOTIF_COLS}&recipient_email=eq.${pgq(email)}&order=created_at.desc&limit=${limit}`),
  add:    (n)                 => sb('notifications', { method: 'POST', body: JSON.stringify(n), prefer: 'return=minimal' }),
  markRead: (id)              => sb(`notifications?id=eq.${id}`, { method: 'PATCH', body: JSON.stringify({ is_read: true }), prefer: 'return=minimal' }),
  markAllRead: (email)        => sb(`notifications?recipient_email=eq.${pgq(email)}&is_read=eq.false`, { method: 'PATCH', body: JSON.stringify({ is_read: true }), prefer: 'return=minimal' }),
  getUnreadCount: (email)     => sb(`notifications?recipient_email=eq.${pgq(email)}&is_read=eq.false&select=id`),
};

/* Create a notification for someone else */
async function createNotif(recipientEmail, type, data) {
  if (!recipientEmail) return;
  const me = getSession();
  if (me && me.email === recipientEmail) return;          // never notify yourself
  try {
    await NDB.add({
      recipient_email: recipientEmail, type,
      actor_name: me?.name || 'Someone',
      actor_avatar: null,                                  // avatars are looked up when the panel opens (keeps rows tiny)
      actor_email: me?.email || null,
      ref_id: data.ref_id || null, ref_type: data.ref_type || null,
      message: data.message || '', is_read: false,
      created_at: new Date().toISOString(),
    });
  } catch (e) { console.log('Notif error:', e); }
}

let notifData = [];

async function openNotifPanel() {
  const me = getSession();
  if (!me) { openAuth(); return; }
  closeMobileMenu();
  $id('userMenu')?.classList.remove('open');
  $id('notifPanel').classList.add('open');
  $id('notifOverlay').classList.add('show');
  await loadNotifs(me.email);
}
function closeNotifPanel() {
  $id('notifPanel')?.classList.remove('open');
  $id('notifOverlay')?.classList.remove('show');
}

async function loadNotifs(email) {
  const list = $id('notifList');
  list.innerHTML = '<div class="notif-empty">⏳ Loading…</div>';
  try {
    notifData = await NDB.get(email);
    const emails = [...new Set(notifData.map(n => n.actor_email).filter(Boolean))];
    let avatars = {};
    if (emails.length) { try { (await DB.getAvatars(emails)).forEach(u => avatars[(u.email || '').toLowerCase()] = u.avatar); } catch {} }
    notifData.forEach(n => n._av = avatars[(n.actor_email || '').toLowerCase()] || '');
    renderNotifs();
    if (notifData.some(n => !n.is_read)) {
      setTimeout(() => NDB.markAllRead(email).then(() => updateNotifBadge(email)).catch(() => {}), 1500);
    }
  } catch (e) {
    list.innerHTML = '<div class="notif-empty">Could not load notifications.<br>Please try again.</div>';
  }
}

function renderNotifs() {
  const list = $id('notifList');
  if (!notifData.length) {
    list.innerHTML = '<div class="notif-empty"><div style="font-size:40px;margin-bottom:12px">🔔</div><p>No notifications yet</p><p style="font-size:12px;margin-top:6px">Likes, comments, new products and offers will show up here.</p></div>';
    return;
  }
  list.innerHTML = notifData.map(n => {
    const isAdmin = ['new_product', 'offer', 'admin_news'].includes(n.type);
    const av = n._av ? `<img src="${esc(n._av)}" alt="">` : (isAdmin ? '🎨' : esc((n.actor_name || '?')[0].toUpperCase()));
    return `<div class="notif-item ${n.is_read ? '' : 'unread'}" data-nid="${esc(n.id)}" tabindex="0" role="button">
      <div class="notif-av">${av}<div class="notif-type-icon">${notifIcon(n.type)}</div></div>
      <div class="notif-body">
        <div class="notif-text"><strong>${esc(n.actor_name)}</strong> ${esc(n.message)}</div>
        <div class="notif-time">${timeAgoN(n.created_at)}</div>
      </div>
      ${n.is_read ? '' : '<div class="notif-dot"></div>'}
    </div>`;
  }).join('');
}

document.addEventListener('click', (e) => {
  const it = e.target.closest && e.target.closest('.notif-item[data-nid]');
  if (it) { const n = notifData.find(x => String(x.id) === it.dataset.nid); if (n) goToNotif(n); }
});
document.addEventListener('keydown', (e) => {
  if (e.key === 'Enter' && e.target.classList && e.target.classList.contains('notif-item')) e.target.click();
});

function notifIcon(type) {
  return ({ like_post: '❤️', comment_post: '💬', share_post: '↗️', like_story: '❤️', comment_story: '💬', new_product: '🎨', offer: '🏷️', admin_news: '📢' })[type] || '🔔';
}

/* open the thing a notification is about */
async function goToNotif(n) {
  closeNotifPanel();
  NDB.markRead(n.id).catch(() => {});
  n.is_read = true;
  if (n.type === 'new_product') {
    if (typeof openDetail === 'function' && n.ref_id) { openDetail(+n.ref_id); return; }
    location.href = 'index.html' + (n.ref_id ? '?p=' + encodeURIComponent(n.ref_id) : ''); return;
  }
  if (n.type === 'offer') { location.href = 'games.html'; return; }
  if (n.type === 'admin_news' && !n.ref_id) { return; }
  const onCommunity = typeof loadPosts === 'function' && typeof loadStories === 'function';
  if (!onCommunity) { location.href = `community.html?${n.ref_type === 'story' ? 'story' : 'post'}=${encodeURIComponent(n.ref_id)}`; return; }
  if (n.ref_type === 'story') focusStory(n.ref_id); else focusPost(n.ref_id);
}

async function focusPost(id) {
  let el = $id('post-' + id);
  if (!el) { try { await loadPosts(); } catch {} el = $id('post-' + id); }
  if (!el) { showToast('That post is no longer available', 'info'); return; }
  el.scrollIntoView({ behavior: 'smooth', block: 'center' });
  el.style.boxShadow = '0 0 0 3px var(--amber)'; setTimeout(() => el.style.boxShadow = '', 2200);
}
async function focusStory(id) {
  try { await loadStories(); } catch {}
  const gi = storyGroups.findIndex(g => g.items.some(s => String(s.id) === String(id)));
  if (gi === -1) { showToast('That story has expired', 'info'); return; }
  sgIdx = gi; sIdx = Math.max(0, storyGroups[gi].items.findIndex(s => String(s.id) === String(id)));
  openStoryViewer(gi);
}

async function updateNotifBadge(email) {
  if (!email) return;
  try { applyUnread((await NDB.getUnreadCount(email)).length); } catch {}
}
async function markAllReadBtn() {
  const me = getSession(); if (!me) return;
  try { await NDB.markAllRead(me.email); await loadNotifs(me.email); updateNotifBadge(me.email); } catch {}
}

/* poll for new notifications — only while the tab is visible, and never twice */
let _notifTimer = null;
function startNotifPolling() {
  const me = getSession(); if (!me) return;
  updateNotifBadge(me.email);
  clearInterval(_notifTimer);
  _notifTimer = setInterval(() => {
    const s = getSession();
    if (!s) { clearInterval(_notifTimer); return; }
    if (!document.hidden) updateNotifBadge(s.email);
  }, 30000);
}
document.addEventListener('visibilitychange', () => { const s = getSession(); if (!document.hidden && s) updateNotifBadge(s.email); });
window.addEventListener('auth:change', () => { if (getSession()) startNotifPolling(); else { clearInterval(_notifTimer); } });

function timeAgoN(iso) {
  if (!iso) return '';
  const m = Math.floor((Date.now() - new Date(iso)) / 60000);
  if (m < 1) return 'Just now';
  if (m < 60) return m + 'm ago';
  const h = Math.floor(m / 60);
  if (h < 24) return h + 'h ago';
  const d = Math.floor(h / 24);
  return d < 7 ? d + 'd ago' : new Date(iso).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
}
