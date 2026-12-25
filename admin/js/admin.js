'use strict';
/* ═══════════════════════════════════════════════════════════
   ADMIN PANEL — core
   (login · dashboard · products · orders · reviews · coupons ·
    traffic · settings/payments).  Community, media, games and
    broadcasts live in admin-community.js
═══════════════════════════════════════════════════════════ */
let allProducts = [], allOrders = [], adminCreds = null;
const knownOrderIds = new Set();

/* ── tiny helpers ── */
const $ = (id) => document.getElementById(id);
const escAdm = (s) => s == null ? '' : String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
const money = (n) => '₹' + Number(n || 0).toLocaleString('en-IN');
const dtShort = (iso) => { try { return new Date(iso).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }); } catch (e) { return ''; } };
const dShort = (iso) => { try { return new Date(iso).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: '2-digit' }); } catch (e) { return ''; } };
const kbOf = (dataUrl) => Math.round(String(dataUrl || '').length * 0.75 / 1024);
const readFileB64 = (file) => new Promise((res, rej) => { const r = new FileReader(); r.onload = (e) => res(e.target.result); r.onerror = rej; r.readAsDataURL(file); });
const tableMissing = (e) => /42P01|PGRST205|relation .* does not exist|Could not find the table/i.test(String(e && e.message));
const colMissing = (e) => /42703|PGRST204|column .* does not exist|Could not find the .* column/i.test(String(e && e.message));
const SETUP_HINT = 'Run <b>OVERHAUL_SETUP.sql</b> in the Supabase SQL Editor first (see the instructions that came with this update), then reload.';

/* draw an image (File or data-URL) smaller and return a data-URL */
function loadImg(src) { return new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = src; }); }
async function shrinkImage(src, { max = 1000, quality = .82, mime = 'image/jpeg' } = {}) {
  const url = typeof src === 'string' ? src : await readFileB64(src);
  const img = await loadImg(url);
  const k = Math.min(1, max / Math.max(img.width, img.height));
  const w = Math.max(1, Math.round(img.width * k)), h = Math.max(1, Math.round(img.height * k));
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const ctx = c.getContext('2d');
  if (mime === 'image/jpeg') { ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, w, h); }
  ctx.drawImage(img, 0, 0, w, h);
  return c.toDataURL(mime, quality);
}

/* phones show tables as cards — give every cell its column heading to display as a label */
function labelTables() {
  document.querySelectorAll('.main table').forEach(t => {
    t.classList.add('rt');
    const heads = [...t.querySelectorAll('thead th')].map(th => th.textContent.trim());
    if (!heads.length) return;
    t.querySelectorAll('tbody tr').forEach(tr => [...tr.children].forEach((td, i) => {
      if (td.hasAttribute('colspan') || td.dataset.label != null) return;
      td.dataset.label = heads[i] || '';
      if (td.childNodes.length > 1 || (td.firstChild && td.firstChild.nodeType === 3)) { const w = document.createElement('div'); w.className = 'tdv'; while (td.firstChild) w.appendChild(td.firstChild); td.appendChild(w); }
      if (/^(actions?|)$/i.test(heads[i] || '') && td.querySelector('button,a')) td.setAttribute('data-actions', '');
    }));
  });
}
let _lt; new MutationObserver(() => { clearTimeout(_lt); _lt = setTimeout(labelTables, 30); }).observe(document.body, { childList: true, subtree: true });

/* click / change delegation — buttons carry data-act="name" data-id="…" (no ids are ever pasted into JS strings) */
const ACT = {};
document.addEventListener('click', (e) => { const b = e.target.closest && e.target.closest('[data-act]'); if (!b) return; const f = ACT[b.dataset.act]; if (f) { e.preventDefault(); f(b.dataset.id, b, e); } });
document.addEventListener('change', (e) => { const b = e.target.closest && e.target.closest('[data-change]'); if (!b) return; const f = ACT[b.dataset.change]; if (f) f(b.dataset.id, b, e); });

/* ══════════ TOAST ══════════ */
let _tt;
function showToast(msg, type = 'success') {
  const t = $('toast'); if (!t) return;
  t.textContent = msg;
  t.style.background = type === 'error' ? '#c0392b' : type === 'info' ? '#2980b9' : '#2d7a4f';
  t.classList.add('show'); clearTimeout(_tt);
  _tt = setTimeout(() => t.classList.remove('show'), type === 'error' ? 4200 : 2800);
}

/* ══════════ LOGIN / SESSION ══════════ */
const PBKDF2_ITER = 100000;
async function hashAdminPw(pass, id) {
  if (!(window.crypto && crypto.subtle)) throw new Error('This page must be opened over https (or localhost) for secure login.');
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(pass), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: new TextEncoder().encode('resin-aura-admin:' + id), iterations: PBKDF2_ITER }, key, 256);
  return 'pbkdf2$' + PBKDF2_ITER + '$' + [...new Uint8Array(bits)].map(b => b.toString(16).padStart(2, '0')).join('');
}
async function loadAdminCreds() {
  try {
    const r = await DB.getAdminCreds();
    const o = {}; r.forEach(x => o[x.key] = x.value);
    adminCreds = { id: o.admin_id || 'admin', password: o.admin_password || 'resign123' };   // defaults only for a brand-new database
    return true;
  } catch (e) { adminCreds = null; return false; }       // never fall back to a default when the database can't be reached
}
async function verifyAdminPass(pass) {
  const stored = String(adminCreds.password || '');
  if (stored.startsWith('pbkdf2$')) return (await hashAdminPw(pass, adminCreds.id)) === stored;
  if (pass !== stored) return false;
  try { const h = await hashAdminPw(pass, adminCreds.id); await DB.setSetting('admin_password', h); adminCreds.password = h; } catch (e) {}   // quietly upgrade to a hashed password
  return true;
}
function loginErr(msg) {
  const el = $('loginErr'); el.textContent = msg; el.style.display = 'block';
  clearTimeout(loginErr._t); loginErr._t = setTimeout(() => el.style.display = 'none', 4500);
}
async function doAdminLogin() {
  const id = $('adminId').value.trim(), pass = $('adminPass').value;
  const btn = $('loginBtn'); btn.disabled = true; btn.textContent = 'Checking…';
  try {
    if (!adminCreds && !(await loadAdminCreds())) { loginErr('Could not reach the database. Check your internet connection and try again.'); return; }
    if (id === adminCreds.id && await verifyAdminPass(pass)) { saveAdminSess(true); showAdminApp(); }
    else loginErr('Incorrect ID or password');
  } catch (e) { loginErr(e.message || 'Login failed'); }
  finally { btn.disabled = false; btn.textContent = 'Login to Admin'; }
}
$('adminPass').addEventListener('keydown', (e) => { if (e.key === 'Enter') doAdminLogin(); });
$('adminId').addEventListener('keydown', (e) => { if (e.key === 'Enter') $('adminPass').focus(); });

function showAdminApp() {
  $('loginScreen').style.display = 'none';
  $('adminApp').style.display = 'block';
  initAdmin();
}
async function checkAdminSession() { if (getAdminSess()) showAdminApp(); }
function adminLogout() {
  if (!confirm('Logout?')) return;
  saveAdminSess(false); clearInterval(pollTimer);
  $('adminApp').style.display = 'none'; $('loginScreen').style.display = 'flex';
  $('adminId').value = ''; $('adminPass').value = '';
  document.title = 'Admin — Resin Aura By Priya';
}

/* ══════════ NAV ══════════ */
const PAGE_TITLES = { dashboard: 'Dashboard', products: 'Products', orders: 'Orders', reviews: 'Reviews', coupons: '🏷️ Coupons & Offers', traffic: '📈 Traffic', settings: 'Settings & Payments', community: '🌸 Community Feed', media: '🗂 Media Library', games: '🎮 Games Management' };
function showPage(name, el) {
  document.querySelectorAll('.page').forEach(p => p.classList.remove('active'));
  document.querySelectorAll('.nav-item').forEach(n => n.classList.remove('active'));
  $('page-' + name).classList.add('active');
  (el || document.querySelector(`.nav-item[data-page="${name}"]`))?.classList.add('active');
  $('topbarTitle').textContent = PAGE_TITLES[name] || name;
  const go = { products: renderProductTable, orders: renderOrderTable, reviews: renderReviewsTable, dashboard: renderDashboard, settings: renderSettingsPage, community: renderCommunityPage, media: renderMediaPage, games: renderGamesPage, coupons: renderCouponsPage, traffic: renderTrafficPage };
  if (go[name]) go[name]();
  closeSidebar(); window.scrollTo(0, 0);
}
function toggleSidebar() { $('sidebar').classList.toggle('open'); $('mobOverlay').classList.toggle('show'); }
function closeSidebar() { $('sidebar').classList.remove('open'); $('mobOverlay').classList.remove('show'); }

/* ══════════ INIT + NEW-ORDER ALERTS ══════════ */
let pollTimer = null;
async function initAdmin() {
  loadAdminCreds();
  [allProducts, allOrders] = await Promise.all([DB.getProducts().catch(() => []), DB.getOrders().catch(() => [])]);
  allOrders.forEach(o => knownOrderIds.add(o.id));
  renderDashboard(); updatePendingBadge();
  clearInterval(pollTimer); pollTimer = setInterval(checkNewOrders, 45000);
}
async function checkNewOrders() {
  if (document.hidden || !getAdminSess()) return;
  try {
    const ids = await sb('orders?select=id&order=created_at.desc&limit=30');
    const fresh = ids.filter(x => !knownOrderIds.has(x.id));
    if (!fresh.length) return;
    allOrders = await DB.getOrders(); allOrders.forEach(o => knownOrderIds.add(o.id));
    const o = allOrders.find(x => x.id === fresh[0].id);
    showToast(`🛍 New order${fresh.length > 1 ? 's' : ''}! ${o ? escAdm(o.customer_name) + ' · ' + money(o.total) : ''}`, 'info');
    updatePendingBadge(); renderDashboard();
    if ($('page-orders').classList.contains('active')) renderOrderTable(true);
  } catch (e) {}
}
function updatePendingBadge() {
  const n = allOrders.filter(o => o.status === 'Pending').length;
  $('pendingBadge').textContent = n; $('pendingBadge').style.display = n ? '' : 'none';
  document.title = (n ? `(${n}) ` : '') + 'Admin — Resin Aura By Priya';
}

/* ══════════ DASHBOARD ══════════ */
function renderDashboard() {
  const live = allOrders.filter(o => o.status !== 'Cancelled');
  const rev = allOrders.filter(o => o.status === 'Delivered').reduce((s, o) => s + (+o.total || 0), 0);
  const open = live.filter(o => o.status !== 'Delivered').reduce((s, o) => s + (+o.total || 0), 0);
  const pend = allOrders.filter(o => o.status === 'Pending').length;
  const payV = allOrders.filter(o => (o.payment_status || '').includes('Pending Verification')).length;
  const today = new Date().toDateString();
  const todayN = allOrders.filter(o => o.created_at && new Date(o.created_at).toDateString() === today).length;
  $('statsGrid').innerHTML = `
    <div class="stat-card"><div class="stat-icon">🛍</div><div class="stat-num">${allOrders.length}</div><div class="stat-label">Total orders</div><div class="stat-sub">${pend} pending · ${todayN} today</div></div>
    <div class="stat-card"><div class="stat-icon">💰</div><div class="stat-num">${money(rev)}</div><div class="stat-label">Revenue (delivered)</div><div class="stat-sub">${money(open)} still in progress</div></div>
    <div class="stat-card"><div class="stat-icon">✅</div><div class="stat-num">${payV}</div><div class="stat-label">Payments to verify</div>${payV ? `<div class="stat-sub"><a href="#" data-act="goVerify" style="color:var(--amber)">Review now →</a></div>` : ''}</div>
    <div class="stat-card"><div class="stat-icon">📦</div><div class="stat-num">${allProducts.length}</div><div class="stat-label">Products</div></div>
    <div class="stat-card" id="visitCard"><div class="stat-icon">👁</div><div class="stat-num">…</div><div class="stat-label">Visitors (7 days)</div></div>`;
  const tbody = $('recentBody'), recent = allOrders.slice(0, 7);
  if (!recent.length) tbody.innerHTML = `<tr><td colspan="5"><div class="empty-state"><div class="icon">🛍</div><p>No orders yet</p></div></td></tr>`;
  else tbody.innerHTML = recent.map(o => `<tr>
    <td><strong style="font-size:12px">${escAdm(o.id)}</strong></td>
    <td>${escAdm(o.customer_name)}</td><td><strong>${money(o.total)}</strong></td>
    <td><span class="tag tag-${escAdm(String(o.status || 'pending').toLowerCase())}">${escAdm(o.status)}</span></td>
    <td style="color:var(--muted);font-size:12px">${escAdm(o.date || '')}</td></tr>`).join('');
  loadVisitCard();
}
ACT.goVerify = () => { $('payFilter').value = 'verify'; showPage('orders'); };
async function loadVisitCard() {
  const card = $('visitCard'); if (!card) return;
  try {
    const since = new Date(Date.now() - 7 * 864e5).toISOString();
    const rows = await sbAll('site_events?select=visitor&kind=eq.view&created_at=gte.' + encodeURIComponent(since), 1000, 8);
    const uniq = new Set(rows.map(r => r.visitor)).size;
    card.innerHTML = `<div class="stat-icon">👁</div><div class="stat-num">${uniq.toLocaleString('en-IN')}</div><div class="stat-label">Visitors (7 days)</div><div class="stat-sub"><a href="#" data-act="goTraffic" style="color:var(--amber)">${rows.length.toLocaleString('en-IN')} page views →</a></div>`;
  } catch (e) {
    card.innerHTML = `<div class="stat-icon">👁</div><div class="stat-num">—</div><div class="stat-label">Visitors (7 days)</div><div class="stat-sub">${tableMissing(e) ? 'Run the SQL to start tracking' : 'Could not load'}</div>`;
  }
}
ACT.goTraffic = () => showPage('traffic');

/* ══════════ PRODUCTS ══════════ */
const imgSrcOf = (p) => p.image ? (p.image.startsWith('data:') || /^https?:/.test(p.image) ? p.image : '../' + p.image) : '';
function renderProductTable() {
  const q = ($('pSearch')?.value || '').toLowerCase();
  const list = q ? allProducts.filter(p => (p.name || '').toLowerCase().includes(q) || (p.category || '').toLowerCase().includes(q)) : allProducts;
  const tbody = $('productBody');
  const heavy = allProducts.filter(p => p.image && p.image.startsWith('data:') && kbOf(p.image) > 150).length;
  $('optimizeNote').innerHTML = heavy ? `⚠️ ${heavy} product image${heavy > 1 ? 's are' : ' is'} large and slow your shop down. <a href="#" data-act="optimizeImages" style="color:var(--amber);font-weight:600">Make them lighter →</a>` : '';
  if (!list.length) { tbody.innerHTML = `<tr><td colspan="6"><div class="empty-state"><div class="icon">📦</div><p>No products</p></div></td></tr>`; return; }
  tbody.innerHTML = list.map(p => {
    const vars = p.variants || [], src = imgSrcOf(p), kb = p.image && p.image.startsWith('data:') ? kbOf(p.image) : 0;
    return `<tr>
      <td>${src ? `<img class="product-thumb" src="${escAdm(src)}" alt="" loading="lazy" onerror="this.style.display='none'">` : '—'}${kb ? `<div style="font-size:10px;margin-top:3px;color:${kb > 250 ? 'var(--danger)' : 'var(--muted)'}">${kb} KB</div>` : ''}</td>
      <td><strong>${escAdm(p.name)}</strong></td><td><strong>${money(p.price)}</strong></td>
      <td style="max-width:170px">${vars.length ? vars.map(v => `<span class="tag tag-cat" style="margin:2px;display:inline-block">${escAdm(v.label)}: ${money(v.price)}</span>`).join('') : '<span style="color:var(--muted);font-size:12px">No variants</span>'}</td>
      <td><span class="tag tag-cat">${escAdm(p.category)}</span></td>
      <td style="white-space:nowrap">
        <button class="btn-sm btn-edit" data-act="editProduct" data-id="${p.id}">Edit</button>
        <button class="btn-sm btn-danger" data-act="deleteProduct" data-id="${p.id}" style="margin-left:6px">Delete</button>
      </td></tr>`;
  }).join('');
}
let editingId = null, imgData = null;
function openProductModal(id) {
  editingId = id || null; imgData = null;
  $('imgPreview').classList.remove('show'); $('pImage').value = ''; $('imgInfo').textContent = '';
  $('variantList').innerHTML = '';
  const cats = [...new Set(allProducts.map(p => p.category).filter(Boolean))];
  $('catList').innerHTML = cats.map(c => `<option value="${escAdm(c)}">`).join('');
  $('notifyRow').style.display = id ? 'none' : 'block';
  if (id) {
    const p = allProducts.find(x => x.id === id); if (!p) return;
    $('productModalTitle').textContent = 'Edit Product';
    $('pName').value = p.name || ''; $('pPrice').value = p.price ?? ''; $('pCat').value = p.category || ''; $('pDesc').value = p.description || '';
    (p.variants || []).forEach(v => addVariantRow(v.label, v.price));
    const s = imgSrcOf(p); if (s) { $('imgPreview').src = s; $('imgPreview').classList.add('show'); }
  } else {
    $('productModalTitle').textContent = 'Add Product';
    ['pName', 'pPrice', 'pCat', 'pDesc'].forEach(i => $(i).value = '');
  }
  $('productModal').classList.add('show');
}
ACT.editProduct = (id) => openProductModal(+id);
function closeProductModal() { $('productModal').classList.remove('show'); }
async function previewImg(input) {
  const f = input.files[0]; if (!f) return;
  try {
    imgData = await shrinkImage(f, { max: 1000, quality: .82 });
    $('imgPreview').src = imgData; $('imgPreview').classList.add('show');
    $('imgInfo').textContent = `Optimised: ${kbOf(imgData)} KB (was ${Math.round(f.size / 1024)} KB)`;
  } catch (e) { showToast('Could not read that image', 'error'); input.value = ''; }
}
function addVariantRow(label = '', price = '') {
  const div = document.createElement('div'); div.className = 'variant-row';
  div.innerHTML = `<input type="text" placeholder="Label (e.g. 4 inch / With Tassel)" value="${escAdm(label)}">
    <input type="number" placeholder="₹ Price" value="${escAdm(price)}" min="0" style="max-width:100px">
    <button class="btn-rm-var" type="button" onclick="this.parentElement.remove()" aria-label="Remove">×</button>`;
  $('variantList').appendChild(div);
}
async function saveProduct() {
  const name = $('pName').value.trim(), price = parseInt($('pPrice').value) || 0, cat = $('pCat').value.trim(), desc = $('pDesc').value.trim();
  if (!name || !cat) { showToast('Please fill Name and Category', 'error'); return; }
  const vars = [];
  document.querySelectorAll('#variantList .variant-row').forEach(row => {
    const ins = row.querySelectorAll('input'); const l = ins[0].value.trim(), p = parseInt(ins[1].value);
    if (l && p > 0) vars.push({ label: l, price: p });
  });
  if (!vars.length && price <= 0) { showToast('Add a base price or at least one variant price', 'error'); return; }
  const btn = $('saveProductBtn'); btn.disabled = true; btn.textContent = 'Saving…';
  try {
    let newId = null;
    if (editingId) {
      const upd = { name, price, category: cat, description: desc, variants: vars };
      if (imgData) upd.image = imgData;
      await DB.updateProduct(editingId, upd);
      const i = allProducts.findIndex(p => p.id === editingId); if (i !== -1) allProducts[i] = { ...allProducts[i], ...upd };
    } else {
      const res = await DB.addProduct({ name, price, category: cat, description: desc, variants: vars, image: imgData || '' });
      if (res && res[0]) { allProducts.push(res[0]); newId = res[0].id; }
      if (newId && $('pNotify').checked) notifyNewProduct(name, newId);
    }
    const wasEdit = !!editingId;
    closeProductModal(); renderProductTable(); renderDashboard();
    showToast(wasEdit ? 'Product updated ✓' : 'Product added ✓');
  } catch (e) { showToast('Error saving product: ' + String(e.message).slice(0, 120), 'error'); }
  finally { btn.disabled = false; btn.textContent = 'Save Product'; }
}
ACT.deleteProduct = async (id) => {
  const p = allProducts.find(x => x.id === +id);
  if (!confirm(`Delete “${p ? p.name : 'this product'}”?`)) return;
  try { await DB.deleteProduct(+id); allProducts = allProducts.filter(x => x.id !== +id); renderProductTable(); renderDashboard(); showToast('Product deleted'); }
  catch (e) { showToast('Error deleting', 'error'); }
};
ACT.optimizeImages = async () => {
  const todo = allProducts.filter(p => p.image && p.image.startsWith('data:') && kbOf(p.image) > 120);
  if (!todo.length) { showToast('All product images are already light ✓', 'info'); return; }
  if (!confirm(`${todo.length} product image(s) are heavy.\n\nThey will be re-saved at 900 px (JPEG). This replaces the originals. Continue?`)) return;
  let saved = 0, done = 0, failed = 0;
  for (const p of todo) {
    showToast(`Optimising ${++done}/${todo.length}…`, 'info');
    try {
      const small = await shrinkImage(p.image, { max: 900, quality: .8 });
      if (small && small.length < p.image.length * 0.9) { await DB.updateProduct(p.id, { image: small }); saved += kbOf(p.image) - kbOf(small); p.image = small; }
    } catch (e) { failed++; }
  }
  renderProductTable();
  showToast(`Done — saved about ${Math.round(saved / 1024 * 10) / 10} MB${failed ? ` (${failed} failed)` : ''} ✓`);
};

/* ══════════ ORDERS ══════════ */
const payKind = (m) => { m = String(m || ''); return /deliver|cod|cash/i.test(m) ? 'cod' : /bank|neft|imps/i.test(m) ? 'bank' : /upi/i.test(m) ? 'upi' : /no payment/i.test(m) ? 'free' : ''; };
const PAY_LABEL = { upi: '📱 UPI', cod: '💵 Cash on delivery', bank: '🏦 Bank transfer', free: '🎁 No payment needed' };
const payLabel = (m) => PAY_LABEL[payKind(m)] || (m ? escAdm(m) : '');
const STATUSES = ['Pending', 'Confirmed', 'Shipped', 'Delivered', 'Cancelled'];
const statusOptions = (cur) => STATUSES.map(s => `<option ${cur === s ? 'selected' : ''}>${s}</option>`).join('');
const waLink = (phone, text) => { const d = String(phone || '').replace(/\D/g, '').slice(-10); return d.length === 10 ? `https://wa.me/91${d}${text ? '?text=' + encodeURIComponent(text) : ''}` : ''; };
const itemsText = (o) => (o.items || []).map(i => `${i.name}${i.variant ? ' (' + i.variant + ')' : ''} ×${i.qty}`).join(', ');

async function renderOrderTable(skipFetch) {
  if (!skipFetch) { try { allOrders = await DB.getOrders(); allOrders.forEach(o => knownOrderIds.add(o.id)); } catch (e) { showToast('Could not refresh orders', 'error'); } }
  const q = ($('oSearch')?.value || '').toLowerCase().trim(), sf = $('statusFilter')?.value || '', pf = $('payFilter')?.value || '';
  let list = allOrders;
  if (q) list = list.filter(o => (o.id || '').toLowerCase().includes(q) || (o.customer_name || '').toLowerCase().includes(q) || (o.phone || '').includes(q) || (o.utr || '').includes(q));
  if (sf) list = list.filter(o => o.status === sf);
  if (pf === 'paid') list = list.filter(o => (o.payment_status || '').includes('Paid'));
  if (pf === 'pending') list = list.filter(o => !o.payment_status || o.payment_status === 'Pending');
  if (pf === 'verify') list = list.filter(o => (o.payment_status || '').includes('Pending Verification'));
  $('orderCount').textContent = `${list.length} of ${allOrders.length}`;
  const tbody = $('orderBody');
  if (!list.length) { tbody.innerHTML = `<tr><td colspan="8"><div class="empty-state"><div class="icon">🛍</div><p>No orders</p></div></td></tr>`; updatePendingBadge(); return; }
  tbody.innerHTML = list.map(o => {
    const ps = o.payment_status || 'Pending';
    const pc = ps.includes('Verified') ? 'tag-paid' : ps.includes('Verification') ? 'tag-pending' : 'tag-unpaid';
    const isCod = payKind(o.payment_method) === 'cod';
    const wa = waLink(o.phone, `Hi ${o.customer_name || ''}, this is Resin Aura By Priya about your order ${o.id}.`);
    return `<tr>
      <td><strong style="font-size:11px">${escAdm(o.id)}</strong></td>
      <td>${escAdm(o.customer_name)}<br><span style="font-size:11px;color:var(--muted)">${escAdm(o.phone)}</span></td>
      <td style="font-size:12px;color:var(--muted);max-width:170px">${escAdm(itemsText(o))}</td>
      <td><strong>${money(o.total)}</strong>${+o.discount ? `<div style="font-size:10px;color:var(--success)">− ${money(o.discount)} ${escAdm(o.coupon_code || '')}</div>` : ''}</td>
      <td><select class="status-select" data-change="setStatus" data-id="${escAdm(o.id)}">${statusOptions(o.status)}</select></td>
      <td>${o.payment_method ? `<div style="font-size:11px;font-weight:600;margin-bottom:3px">${payLabel(o.payment_method)}</div>` : ''}
        <span class="tag ${pc}" style="font-size:10px">${escAdm(isCod && ps === 'Pending' ? 'Pay on delivery' : ps)}</span>
        ${o.utr ? `<br><span style="font-size:10px;color:var(--muted)">UTR: ${escAdm(o.utr)}</span>` : ''}
        ${ps.includes('Pending Verification') ? `<br><button class="btn-verify" style="margin-top:4px" data-act="verify" data-id="${escAdm(o.id)}">✓ Verify</button>`
          : (!ps.includes('Verified') && (isCod || o.status === 'Delivered')) ? `<br><button class="btn-verify" style="margin-top:4px;background:var(--muted)" data-act="markPaid" data-id="${escAdm(o.id)}">✓ Mark paid</button>` : ''}
      </td>
      <td style="font-size:11px;color:var(--muted)">${escAdm(o.date || dShort(o.created_at))}</td>
      <td style="white-space:nowrap">
        <button class="btn-sm btn-view" data-act="viewOrder" data-id="${escAdm(o.id)}">Details</button>
        ${wa ? `<a class="btn-sm btn-view" href="${wa}" target="_blank" rel="noopener" style="margin-left:4px;text-decoration:none;background:#e7f8ee;color:#1a7f45" title="WhatsApp customer">💬</a>` : ''}
        <button class="btn-sm btn-danger" data-act="deleteOrder" data-id="${escAdm(o.id)}" style="margin-left:4px">Del</button>
      </td></tr>`;
  }).join('');
  updatePendingBadge();
}
ACT.setStatus = async (id, el) => {
  const status = el.value, o = allOrders.find(x => x.id === id); if (!o) return;
  if (status === 'Cancelled' && !confirm('Mark this order as cancelled?')) { el.value = o.status; return; }
  try {
    const logs = [...(o.order_logs || []), { time: new Date().toLocaleString('en-IN'), action: `Status changed to "${status}"` }];
    await DB.updateOrder(id, { status, order_logs: logs });
    o.status = status; o.order_logs = logs;
    updatePendingBadge(); renderDashboard(); showToast(`Order → ${status} ✓`);
    if (['Delivered'].includes(status) && !(o.payment_status || '').includes('Verified') && payKind(o.payment_method) === 'cod') renderOrderTable(true);
  } catch (e) { el.value = o.status; showToast('Error updating status', 'error'); }
};
async function setPaid(id, label) {
  const o = allOrders.find(x => x.id === id); if (!o) return;
  try {
    const logs = [...(o.order_logs || []), { time: new Date().toLocaleString('en-IN'), action: label }];
    await DB.updateOrder(id, { payment_status: 'Paid (Verified)', order_logs: logs });
    o.payment_status = 'Paid (Verified)'; o.order_logs = logs;
    renderOrderTable(true); renderDashboard(); showToast('Payment marked as paid ✓');
  } catch (e) { showToast('Error saving', 'error'); }
}
ACT.verify = (id) => { if (confirm('Mark this payment as verified?')) setPaid(id, 'Payment verified by admin'); };
ACT.markPaid = (id) => { if (confirm('Mark this order as paid?')) setPaid(id, 'Marked as paid by admin'); };
ACT.deleteOrder = async (id) => {
  if (!confirm('Delete this order?')) return;
  try { await DB.deleteOrder(id); allOrders = allOrders.filter(o => o.id !== id); renderOrderTable(true); renderDashboard(); showToast('Order deleted'); }
  catch (e) { showToast('Error deleting', 'error'); }
};
ACT.viewOrder = (id) => {
  const o = allOrders.find(x => x.id === id); if (!o) return;
  const logs = o.order_logs || [], ps = o.payment_status || 'Pending';
  const wa = waLink(o.phone, `Hi ${o.customer_name || ''}, this is Resin Aura By Priya about your order ${o.id}.`);
  $('orderModalBox').innerHTML = `
    <div class="modal-header"><h3>Order details</h3><button class="btn-close" onclick="closeOrderModal()" aria-label="Close">×</button></div>
    <div class="order-detail-row"><span class="odl">Order ID</span><span class="odv">${escAdm(o.id)}</span></div>
    <div class="order-detail-row"><span class="odl">Date</span><span class="odv">${escAdm(o.date || dtShort(o.created_at))}</span></div>
    <div class="order-detail-row"><span class="odl">Customer</span><span class="odv">${escAdm(o.customer_name)}</span></div>
    <div class="order-detail-row"><span class="odl">Phone</span><span class="odv">${escAdm(o.phone)} ${wa ? `<a href="${wa}" target="_blank" rel="noopener" style="margin-left:6px;color:#1a7f45;font-weight:600;text-decoration:none">💬 WhatsApp</a>` : ''}</span></div>
    <div class="order-detail-row"><span class="odl">Email</span><span class="odv">${escAdm(o.email || o.customer_email || '—')}</span></div>
    <div class="order-detail-row"><span class="odl">Address</span><span class="odv" style="white-space:pre-line">${escAdm(o.address)}</span></div>
    <div class="order-detail-row"><span class="odl">Items</span><span class="odv">${(o.items || []).map(i => `${escAdm(i.name)}${i.variant ? ' (' + escAdm(i.variant) + ')' : ''} ×${+i.qty || 1} = ${money((+i.price || 0) * (+i.qty || 1))}`).join('<br>')}</span></div>
    ${+o.discount ? `<div class="order-detail-row"><span class="odl">Coupon</span><span class="odv">${escAdm(o.coupon_code || '')} — ${money(o.discount)} off</span></div>` : (o.coupon_code ? `<div class="order-detail-row"><span class="odl">Coupon</span><span class="odv">${escAdm(o.coupon_code)} (free delivery)</span></div>` : '')}
    <div class="order-detail-row"><span class="odl">Total</span><span class="odv" style="color:var(--amber);font-size:16px">${money(o.total)}</span></div>
    ${o.note ? `<div class="order-detail-row"><span class="odl">Custom details</span><span class="odv">${escAdm(o.note)}</span></div>` : ''}
    <div class="payment-row">
      <div class="p-label">Payment</div>
      <div class="p-val">${o.payment_method ? payLabel(o.payment_method) + ' · ' : ''}${escAdm(ps)}</div>
      ${o.utr ? `<div class="p-label" style="margin-top:6px">UTR</div><div class="utr-val">${escAdm(o.utr)}</div>` : ''}
      ${ps.includes('Pending Verification') ? `<button class="btn-verify" style="margin-top:8px" data-act="verify" data-id="${escAdm(o.id)}">✓ Verify payment</button>`
        : !ps.includes('Verified') ? `<button class="btn-verify" style="margin-top:8px;background:var(--muted)" data-act="markPaid" data-id="${escAdm(o.id)}">✓ Mark as paid</button>` : ''}
    </div>
    <div class="order-detail-row"><span class="odl">Status</span>
      <select class="status-select" data-change="setStatus" data-id="${escAdm(o.id)}">${statusOptions(o.status)}</select></div>
    <div class="log-section">
      <div class="log-title">📋 Activity log</div>
      ${logs.length ? logs.map(l => `<div class="log-entry-a"><div class="log-dot-a"></div><div><div class="log-action-a">${escAdm(l.action)}</div><div class="log-time-a">${escAdm(l.time)}</div></div></div>`).join('') : '<p style="font-size:13px;color:var(--muted)">No activity yet.</p>'}
      <div class="log-note-form"><label>Add note</label>
        <textarea id="logNote" placeholder="e.g. Called customer, dispatched via DTDC…"></textarea>
        <button class="btn-log" data-act="addLog" data-id="${escAdm(o.id)}">Add note</button></div>
    </div>`;
  $('orderModal').classList.add('show');
};
ACT.addLog = async (id) => {
  const note = $('logNote')?.value.trim(); if (!note) { showToast('Please type a note', 'error'); return; }
  const o = allOrders.find(x => x.id === id); if (!o) return;
  const logs = [...(o.order_logs || []), { time: new Date().toLocaleString('en-IN'), action: note }];
  try { await DB.updateOrder(id, { order_logs: logs }); o.order_logs = logs; closeOrderModal(); showToast('Note added ✓'); }
  catch (e) { showToast('Error adding note', 'error'); }
};
function closeOrderModal() { $('orderModal').classList.remove('show'); }
function exportOrdersCSV() {
  const cell = (v) => '"' + String(v == null ? '' : v).replace(/"/g, '""') + '"';
  const head = ['Order ID', 'Date', 'Customer', 'Phone', 'Email', 'Address', 'Items', 'Subtotal', 'Discount', 'Coupon', 'Total', 'Payment method', 'Payment status', 'UTR', 'Status', 'Note'];
  const rows = allOrders.map(o => [o.id, o.date || o.created_at, o.customer_name, o.phone, o.email || o.customer_email, (o.address || '').replace(/\n/g, ', '), itemsText(o), (+o.total || 0) + (+o.discount || 0), o.discount || 0, o.coupon_code || '', o.total, o.payment_method || '', o.payment_status || '', o.utr || '', o.status, o.note || ''].map(cell).join(','));
  const blob = new Blob(['\ufeff' + [head.map(cell).join(','), ...rows].join('\r\n')], { type: 'text/csv;charset=utf-8' });
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = 'orders-' + new Date().toISOString().slice(0, 10) + '.csv';
  document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}

/* ══════════ REVIEWS ══════════ */
async function renderReviewsTable() {
  const tbody = $('reviewBody');
  tbody.innerHTML = `<tr><td colspan="6"><div class="empty-state"><div class="icon">⏳</div><p>Loading…</p></div></td></tr>`;
  try {
    const reviews = await sb('reviews?order=created_at.desc&limit=200');
    if (!reviews.length) { tbody.innerHTML = `<tr><td colspan="6"><div class="empty-state"><div class="icon">⭐</div><p>No reviews yet</p></div></td></tr>`; return; }
    tbody.innerHTML = reviews.map(r => `<tr>
      <td>${r.photo ? `<img src="${escAdm(r.photo)}" alt="" loading="lazy" style="width:50px;height:50px;border-radius:8px;object-fit:cover">` : `<div style="width:50px;height:50px;border-radius:8px;background:var(--warm);display:flex;align-items:center;justify-content:center;font-size:20px">👤</div>`}</td>
      <td><strong>${escAdm(r.customer_name)}</strong>${r.product_name ? `<div style="font-size:11px;color:var(--muted)">${escAdm(r.product_name)}</div>` : ''}</td>
      <td>${'⭐'.repeat(Math.max(0, Math.min(5, +r.rating || 5)))}</td>
      <td style="max-width:240px;font-size:13px">${escAdm(r.comment || '')}</td>
      <td><span class="tag ${r.approved ? 'tag-delivered' : 'tag-pending'}">${r.approved ? 'Published' : 'Pending'}</span></td>
      <td style="white-space:nowrap">${!r.approved ? `<button class="btn-sm btn-verify" data-act="approveReview" data-id="${r.id}">Approve</button> ` : `<button class="btn-sm btn-edit" data-act="hideReview" data-id="${r.id}">Hide</button> `}
        <button class="btn-sm btn-danger" data-act="deleteReview" data-id="${r.id}">Delete</button></td></tr>`).join('');
  } catch (e) { tbody.innerHTML = `<tr><td colspan="6"><div class="empty-state"><p>Could not load reviews</p></div></td></tr>`; }
}
ACT.approveReview = async (id) => { try { await sb('reviews?id=eq.' + id, { method: 'PATCH', body: JSON.stringify({ approved: true }) }); showToast('Review published ✓'); renderReviewsTable(); } catch (e) { showToast('Error', 'error'); } };
ACT.hideReview = async (id) => { try { await sb('reviews?id=eq.' + id, { method: 'PATCH', body: JSON.stringify({ approved: false }) }); showToast('Review hidden'); renderReviewsTable(); } catch (e) { showToast('Error', 'error'); } };
ACT.deleteReview = async (id) => { if (!confirm('Delete this review?')) return; try { await sb('reviews?id=eq.' + id, { method: 'DELETE', prefer: 'return=minimal' }); showToast('Review deleted'); renderReviewsTable(); } catch (e) { showToast('Error', 'error'); } };

/* ══════════ COUPONS & OFFERS ══════════ */
let allCoupons = [], showIssued = false;
const couponDesc = (c) => c.kind === 'percent' ? `${+c.amount}% off${+c.max_discount ? ` (max ${money(c.max_discount)})` : ''}` : c.kind === 'flat' ? `${money(c.amount)} off` : 'Free delivery';
async function renderCouponsPage() {
  const el = $('couponsContent');
  el.innerHTML = '<div style="text-align:center;padding:40px;color:var(--muted)">⏳ Loading…</div>';
  try { allCoupons = await sb('coupons?order=created_at.desc&limit=500'); }
  catch (e) {
    el.innerHTML = `<div class="section-card"><div class="empty-state"><div class="icon">🏷️</div><p>${tableMissing(e) ? SETUP_HINT : 'Could not load coupons.<br><small>' + escAdm(e.message).slice(0, 160) + '</small>'}</p></div></div>`; return;
  }
  const mine = allCoupons.filter(c => !c.issued_from), issued = allCoupons.filter(c => c.issued_from);
  const list = showIssued ? allCoupons : mine;
  const now = Date.now();
  const state = (c) => !c.active ? ['Off', 'tag-unpaid'] : (c.expires_at && new Date(c.expires_at) < now) ? ['Expired', 'tag-cancelled'] : (c.max_uses && (c.used_count || 0) >= c.max_uses) ? ['Used up', 'tag-cancelled'] : ['Running', 'tag-delivered'];
  el.innerHTML = `
    <div class="section-card">
      <div class="section-card-header"><span class="section-card-title">Coupons &amp; offers</span>
        <div style="display:flex;gap:8px;flex-wrap:wrap"><button class="btn-add" data-act="newCoupon">+ New coupon</button></div></div>
      <p style="font-size:13px;color:var(--muted);padding:0 0 12px">Customers type these at checkout. Switch a coupon <b>Off</b> any time to stop it instantly. Codes used by the Spin wheel, Scratch card and Quiz must be listed here and switched on, otherwise they won’t be given out.</p>
      <div class="table-wrap"><table>
        <thead><tr><th>Code</th><th>Offer</th><th>Min. order</th><th>Used</th><th>Valid till</th><th>Status</th><th>Actions</th></tr></thead>
        <tbody>${list.length ? list.map(c => { const [st, cls] = state(c); return `<tr style="${st === 'Running' ? '' : 'opacity:.7'}">
          <td><strong style="font-family:ui-monospace,Menlo,monospace">${escAdm(c.code)}</strong>${c.label ? `<div style="font-size:11px;color:var(--muted)">${escAdm(c.label)}</div>` : ''}</td>
          <td>${escAdm(couponDesc(c))}</td><td>${+c.min_order ? money(c.min_order) : '—'}</td>
          <td>${+c.used_count || 0}${c.max_uses ? ' / ' + c.max_uses : ''}</td>
          <td style="font-size:12px">${c.expires_at ? dShort(c.expires_at) : 'No expiry'}</td>
          <td><span class="tag ${cls}">${st}</span></td>
          <td style="white-space:nowrap">
            <button class="btn-sm ${c.active ? 'btn-edit' : 'btn-verify'}" data-act="toggleCoupon" data-id="${c.id}">${c.active ? 'Turn off' : 'Turn on'}</button>
            <button class="btn-sm btn-view" data-act="editCoupon" data-id="${c.id}" style="margin-left:4px">Edit</button>
            <button class="btn-sm btn-danger" data-act="deleteCoupon" data-id="${c.id}" style="margin-left:4px">Del</button></td></tr>`; }).join('')
          : `<tr><td colspan="7"><div class="empty-state"><div class="icon">🏷️</div><p>No coupons yet — create your first one.</p></div></td></tr>`}</tbody></table></div>
      ${issued.length ? `<div style="padding:12px 0 0;font-size:12px;color:var(--muted)">${issued.length} single-use code${issued.length > 1 ? 's' : ''} given out by the games. <a href="#" data-act="toggleIssued" style="color:var(--amber);font-weight:600">${showIssued ? 'Hide them' : 'Show them'}</a>
        ${issued.length > 20 ? ` · <a href="#" data-act="cleanIssued" style="color:var(--danger)">Delete used/expired ones</a>` : ''}</div>` : ''}
    </div>`;
}
ACT.toggleIssued = () => { showIssued = !showIssued; renderCouponsPage(); };
ACT.cleanIssued = async () => {
  const dead = allCoupons.filter(c => c.issued_from && ((c.max_uses && (c.used_count || 0) >= c.max_uses) || (c.expires_at && new Date(c.expires_at) < Date.now())));
  if (!dead.length) { showToast('Nothing to clean', 'info'); return; }
  if (!confirm(`Delete ${dead.length} used/expired game codes?`)) return;
  try { await sb('coupons?id=in.(' + dead.map(c => +c.id).join(',') + ')', { method: 'DELETE', prefer: 'return=minimal' }); showToast('Cleaned ✓'); renderCouponsPage(); } catch (e) { showToast('Error', 'error'); }
};
function couponForm(c) {
  c = c || { code: '', kind: 'percent', amount: 10, min_order: 0, max_discount: '', max_uses: '', expires_at: null, label: '', active: true };
  const exp = c.expires_at ? new Date(new Date(c.expires_at).getTime() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 10) : '';
  $('orderModalBox').innerHTML = `
    <div class="modal-header"><h3>${c.id ? 'Edit coupon' : 'New coupon'}</h3><button class="btn-close" onclick="closeOrderModal()" aria-label="Close">×</button></div>
    <div class="form-group"><label>Code *</label><input type="text" id="cpCode" value="${escAdm(c.code)}" maxlength="20" placeholder="e.g. DIWALI10" style="text-transform:uppercase;font-family:ui-monospace,Menlo,monospace" ${c.id ? 'readonly' : ''}></div>
    <div class="form-group"><label>Type</label><select id="cpKind" onchange="cpKindChanged()">
      <option value="percent" ${c.kind === 'percent' ? 'selected' : ''}>Percentage off</option>
      <option value="flat" ${c.kind === 'flat' ? 'selected' : ''}>Flat amount off (₹)</option>
      <option value="freeship" ${c.kind === 'freeship' ? 'selected' : ''}>Free delivery</option></select></div>
    <div class="form-group" id="cpAmtRow"><label id="cpAmtLbl">Amount</label><input type="number" id="cpAmount" value="${escAdm(c.amount)}" min="1" step="1"></div>
    <div class="form-group" id="cpMaxRow"><label>Maximum discount (₹) <span style="font-weight:400;color:var(--muted)">— optional cap for % offers</span></label><input type="number" id="cpMaxDisc" value="${escAdm(c.max_discount || '')}" min="0" placeholder="No cap"></div>
    <div class="form-group"><label>Minimum order (₹)</label><input type="number" id="cpMin" value="${escAdm(c.min_order || 0)}" min="0"></div>
    <div class="form-group"><label>Valid until <span style="font-weight:400;color:var(--muted)">— optional</span></label><input type="date" id="cpExp" value="${exp}"></div>
    <div class="form-group"><label>Total uses allowed <span style="font-weight:400;color:var(--muted)">— blank = unlimited</span></label><input type="number" id="cpMaxUses" value="${escAdm(c.max_uses || '')}" min="1" placeholder="Unlimited"></div>
    <div class="form-group"><label>Short note <span style="font-weight:400;color:var(--muted)">— for you</span></label><input type="text" id="cpLabel" value="${escAdm(c.label || '')}" maxlength="60" placeholder="e.g. Diwali sale"></div>
    <label style="display:flex;align-items:center;gap:8px;font-size:14px;margin-bottom:14px"><input type="checkbox" id="cpActive" ${c.active !== false ? 'checked' : ''}> Running (customers can use it)</label>
    <div class="modal-actions"><button class="btn-cancel-m" onclick="closeOrderModal()">Cancel</button><button class="btn-save" data-act="saveCoupon" data-id="${c.id || ''}">Save coupon</button></div>`;
  $('orderModal').classList.add('show'); cpKindChanged();
}
function cpKindChanged() {
  const k = $('cpKind').value;
  $('cpAmtRow').style.display = k === 'freeship' ? 'none' : 'block'; $('cpMaxRow').style.display = k === 'percent' ? 'block' : 'none';
  $('cpAmtLbl').textContent = k === 'percent' ? 'Percent off (1–100)' : 'Rupees off';
}
ACT.newCoupon = () => couponForm();
ACT.editCoupon = (id) => couponForm(allCoupons.find(c => String(c.id) === String(id)));
ACT.toggleCoupon = async (id) => {
  const c = allCoupons.find(x => String(x.id) === String(id)); if (!c) return;
  try { await sb('coupons?id=eq.' + c.id, { method: 'PATCH', body: JSON.stringify({ active: !c.active }), prefer: 'return=minimal' }); showToast(c.active ? 'Coupon turned off' : 'Coupon is running ✓', 'info'); renderCouponsPage(); }
  catch (e) { showToast('Error', 'error'); }
};
ACT.deleteCoupon = async (id) => {
  const c = allCoupons.find(x => String(x.id) === String(id)); if (!c) return;
  if (!confirm(`Delete coupon ${c.code}? (To pause it, use “Turn off” instead.)`)) return;
  try { await sb('coupons?id=eq.' + c.id, { method: 'DELETE', prefer: 'return=minimal' }); showToast('Coupon deleted'); renderCouponsPage(); } catch (e) { showToast('Error', 'error'); }
};
ACT.saveCoupon = async (id) => {
  const code = $('cpCode').value.trim().toUpperCase(), kind = $('cpKind').value;
  const amount = kind === 'freeship' ? 0 : parseFloat($('cpAmount').value), min = parseInt($('cpMin').value) || 0;
  const maxd = parseInt($('cpMaxDisc').value) || null, maxUses = parseInt($('cpMaxUses').value) || null;
  const expV = $('cpExp').value, expires = expV ? new Date(expV + 'T23:59:59').toISOString() : null;
  if (!/^[A-Z0-9_-]{3,20}$/.test(code)) { showToast('Code: 3–20 letters / numbers (no spaces)', 'error'); return; }
  if (kind === 'percent' && !(amount >= 1 && amount <= 100)) { showToast('Percent must be between 1 and 100', 'error'); return; }
  if (kind === 'flat' && !(amount > 0)) { showToast('Enter the rupees off', 'error'); return; }
  const row = { kind, amount, min_order: min, max_discount: kind === 'percent' ? maxd : null, max_uses: maxUses, expires_at: expires, label: $('cpLabel').value.trim() || null, active: $('cpActive').checked };
  try {
    if (id) await sb('coupons?id=eq.' + id, { method: 'PATCH', body: JSON.stringify(row), prefer: 'return=minimal' });
    else await sb('coupons', { method: 'POST', body: JSON.stringify({ code, used_count: 0, ...row }), prefer: 'return=minimal' });
    closeOrderModal(); showToast('Coupon saved ✓'); renderCouponsPage();
  } catch (e) { showToast(/duplicate|23505|409/i.test(e.message) ? 'That code already exists' : 'Error saving: ' + String(e.message).slice(0, 100), 'error'); }
};

/* ══════════ TRAFFIC ══════════ */
let trafficDays = 7;
async function renderTrafficPage() {
  const el = $('trafficContent');
  const siteUrl = location.origin + location.pathname.replace(/admin\/?(index\.html)?$/, '');
  el.innerHTML = `<div style="text-align:center;padding:40px;color:var(--muted)">⏳ Loading traffic…</div>`;
  let rows;
  try {
    const since = new Date(Date.now() - (trafficDays === 1 ? 1 : trafficDays) * 864e5);
    if (trafficDays === 1) since.setTime(new Date().setHours(0, 0, 0, 0));
    rows = await sbAll('site_events?select=kind,path,ref,visitor,source,device,created_at&order=created_at.asc&created_at=gte.' + encodeURIComponent(since.toISOString()), 1000, 30);
  } catch (e) {
    el.innerHTML = `<div class="section-card"><div class="empty-state"><div class="icon">📈</div><p>${tableMissing(e) ? SETUP_HINT : 'Could not load traffic.<br><small>' + escAdm(e.message).slice(0, 160) + '</small>'}</p></div></div>`; return;
  }
  const uniq = (arr) => new Set(arr.map(r => r.visitor)).size;
  const by = (k) => rows.filter(r => r.kind === k);
  const views = by('view'), prod = by('product'), cart = by('cart'), chk = by('checkout'), ord = by('order');
  const visitors = uniq(views.length ? views : rows);
  const pct = (a, b) => b ? Math.round(a / b * 100) + '%' : '—';
  // per-day
  const days = []; const base = new Date(); base.setHours(0, 0, 0, 0);
  const nDays = trafficDays === 1 ? 1 : trafficDays;
  for (let i = nDays - 1; i >= 0; i--) { const d = new Date(base.getTime() - i * 864e5); days.push({ key: d.toDateString(), label: d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' }), views: 0, vis: new Set() }); }
  views.forEach(r => { const k = new Date(r.created_at).toDateString(); const d = days.find(x => x.key === k); if (d) { d.views++; d.vis.add(r.visitor); } });
  const maxV = Math.max(1, ...days.map(d => d.views));
  const tally = (list, f) => { const m = new Map(); list.forEach(r => { const k = f(r) || '—'; if (!m.has(k)) m.set(k, { n: 0, v: new Set() }); const o = m.get(k); o.n++; o.v.add(r.visitor); }); return [...m.entries()].map(([k, o]) => ({ k, n: o.n, v: o.v.size })).sort((a, b) => b.v - a.v || b.n - a.n); };
  const srcs = tally(views, r => r.source), top = tally(prod, r => r.ref).slice(0, 8), pages = tally(views, r => r.path).slice(0, 6);
  const mob = uniq(views.filter(r => r.device === 'mobile')), desk = uniq(views.filter(r => r.device !== 'mobile'));
  const bar = (n, max, color = 'var(--amber)') => `<div style="flex:1;background:var(--warm);border-radius:6px;height:10px;overflow:hidden"><div style="width:${Math.max(2, Math.round(n / Math.max(1, max) * 100))}%;height:100%;background:${color}"></div></div>`;
  const listRows = (arr, label) => arr.length ? arr.map(x => `<div style="display:flex;align-items:center;gap:10px;padding:6px 0;font-size:13px"><div style="width:42%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap" title="${escAdm(x.k)}">${escAdm(x.k)}</div>${bar(x.v, arr[0].v)}<div style="width:70px;text-align:right;color:var(--muted)">${x.v} <span style="font-size:11px">${label}</span></div></div>`).join('') : '<p style="color:var(--muted);font-size:13px;padding:8px 0">No data yet.</p>';
  const funnel = [['Visitors', uniq(views)], ['Viewed a product', uniq(prod)], ['Added to cart', uniq(cart)], ['Started checkout', uniq(chk)], ['Placed an order', uniq(ord)]];
  const rangeBtn = (d, t) => `<button class="btn-add" data-act="trafficRange" data-id="${d}" style="background:${trafficDays === d ? 'var(--amber)' : 'var(--muted)'}">${t}</button>`;
  el.innerHTML = `
    <div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:16px;align-items:center">${rangeBtn(1, 'Today')}${rangeBtn(7, '7 days')}${rangeBtn(30, '30 days')}${rangeBtn(90, '90 days')}
      <span style="font-size:12px;color:var(--muted);margin-left:auto">Your own visits (while logged in to admin) aren’t counted.</span></div>
    <div class="stats-grid" style="margin-bottom:20px">
      <div class="stat-card"><div class="stat-icon">👁</div><div class="stat-num">${visitors.toLocaleString('en-IN')}</div><div class="stat-label">Unique visitors</div></div>
      <div class="stat-card"><div class="stat-icon">📄</div><div class="stat-num">${views.length.toLocaleString('en-IN')}</div><div class="stat-label">Page views</div></div>
      <div class="stat-card"><div class="stat-icon">🛒</div><div class="stat-num">${uniq(cart)}</div><div class="stat-label">Added to cart</div><div class="stat-sub">${pct(uniq(cart), uniq(views))} of visitors</div></div>
      <div class="stat-card"><div class="stat-icon">🛍</div><div class="stat-num">${uniq(ord)}</div><div class="stat-label">Orders placed</div><div class="stat-sub">${pct(uniq(ord), uniq(views))} of visitors</div></div>
    </div>
    ${!rows.length ? `<div class="section-card" style="margin-bottom:20px"><div style="padding:6px 0;font-size:14px;line-height:1.6">No visits recorded in this period yet. Tracking starts as soon as the new website files are live — give it a day, then share your shop link on Instagram / WhatsApp and come back here.</div></div>` : ''}
    <div class="section-card" style="margin-bottom:20px"><div class="section-card-header"><span class="section-card-title">Visits per day</span></div>
      <div style="display:flex;align-items:flex-end;gap:${nDays > 30 ? 1 : 4}px;height:140px;padding:8px 0 0;overflow-x:auto">${days.map(d => `<div title="${d.label}: ${d.views} views, ${d.vis.size} visitors" style="flex:1;min-width:${nDays > 30 ? 4 : 14}px;display:flex;flex-direction:column;justify-content:flex-end;align-items:center;height:100%"><div style="width:100%;background:var(--amber);border-radius:4px 4px 0 0;height:${d.views ? Math.max(3, Math.round(d.views / maxV * 100)) : 0}%"></div></div>`).join('')}</div>
      <div style="display:flex;justify-content:space-between;font-size:11px;color:var(--muted);padding-top:6px"><span>${days[0].label}</span><span>${days[days.length - 1].label}</span></div></div>
    <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(300px,1fr));gap:20px;margin-bottom:20px">
      <div class="section-card"><div class="section-card-header"><span class="section-card-title">Where visitors come from</span></div>${listRows(srcs.slice(0, 8), 'visitors')}</div>
      <div class="section-card"><div class="section-card-header"><span class="section-card-title">From visit to order</span></div>
        ${funnel.map(([t, n]) => `<div style="display:flex;align-items:center;gap:10px;padding:7px 0;font-size:13px"><div style="width:42%">${t}</div>${bar(n, funnel[0][1] || 1, 'var(--success)')}<div style="width:70px;text-align:right;color:var(--muted)">${n}</div></div>`).join('')}</div>
      <div class="section-card"><div class="section-card-header"><span class="section-card-title">Most viewed products</span></div>${listRows(top, 'visitors')}</div>
      <div class="section-card"><div class="section-card-header"><span class="section-card-title">Devices &amp; pages</span></div>
        <div style="display:flex;align-items:center;gap:10px;padding:6px 0;font-size:13px"><div style="width:42%">📱 Mobile</div>${bar(mob, Math.max(mob, desk))}<div style="width:70px;text-align:right;color:var(--muted)">${mob}</div></div>
        <div style="display:flex;align-items:center;gap:10px;padding:6px 0;font-size:13px"><div style="width:42%">🖥 Desktop</div>${bar(desk, Math.max(mob, desk), 'var(--info)')}<div style="width:70px;text-align:right;color:var(--muted)">${desk}</div></div>
        <div style="height:10px"></div>${listRows(pages, 'visitors')}</div>
    </div>
    <div class="section-card"><div class="section-card-header"><span class="section-card-title">🔗 Track where your followers come from</span></div>
      <p style="font-size:13px;color:var(--muted);margin-bottom:10px;line-height:1.6">Put a different link in each place you share the shop. The “Where visitors come from” list then shows which one actually brings people.</p>
      <div style="display:flex;gap:8px;flex-wrap:wrap"><input type="text" id="utmName" class="table-search" placeholder="Where will you share it? e.g. instagram-bio" value="instagram" style="flex:1;min-width:180px">
        <button class="btn-add" data-act="makeUtm">Make link</button></div>
      <div id="utmOut" style="margin-top:10px;font-size:13px;word-break:break-all"></div>
    </div>`;
  ACT.makeUtm.site = siteUrl;
}
ACT.trafficRange = (d) => { trafficDays = +d; renderTrafficPage(); };
ACT.makeUtm = () => {
  const n = ($('utmName').value || 'share').trim().toLowerCase().replace(/[^a-z0-9_-]+/g, '-').slice(0, 30) || 'share';
  const url = (ACT.makeUtm.site || location.origin + '/') + '?utm_source=' + n;
  $('utmOut').innerHTML = `<code style="background:var(--warm);padding:6px 10px;border-radius:8px;display:inline-block">${escAdm(url)}</code> <button class="btn-sm btn-edit" data-act="copyUtm" data-id="${escAdm(url)}">Copy</button>`;
};
ACT.copyUtm = async (url) => { try { await navigator.clipboard.writeText(url); showToast('Link copied ✓', 'info'); } catch (e) { showToast('Select and copy the link manually', 'info'); } };

/* ══════════ SETTINGS · PAYMENTS · QR ══════════ */
const SET_KEYS = ['store_announcement', 'store_wa', 'pay_upi_id', 'pay_upi_name', 'pay_methods', 'pay_bank', 'pay_cod_note', 'quiz_coupon'];
async function renderSettingsPage() {
  const root = $('settingsContent');
  root.innerHTML = '<div style="text-align:center;padding:40px;color:var(--muted)">⏳ Loading…</div>';
  let s = {}; try { s = await DB.getSettings(SET_KEYS); } catch (e) {}
  let m = { upi: true, cod: true, bank: false }; try { m = { ...m, ...JSON.parse(s.pay_methods || '{}') }; } catch (e) {}
  const card = (title, body, extra = '') => `<div class="section-card" style="margin-bottom:20px"><div class="section-card-header"><span class="section-card-title">${title}</span>${extra}</div><div style="padding:6px 0 4px">${body}</div></div>`;
  const chk = (id, on, label, hint) => `<label style="display:flex;gap:10px;align-items:flex-start;padding:8px 0;cursor:pointer"><input type="checkbox" id="${id}" ${on ? 'checked' : ''} style="margin-top:3px;width:17px;height:17px"><span><b style="font-size:14px">${label}</b><br><span style="font-size:12px;color:var(--muted)">${hint}</span></span></label>`;
  root.innerHTML =
    card('💳 Payments &amp; checkout', `
      <p style="font-size:13px;color:var(--muted);margin-bottom:14px;line-height:1.6">These control what customers see when they pay. Changes show on the shop within about 5 minutes.</p>
      <div style="max-width:520px">
      <div class="form-group"><label>Your UPI ID</label><input type="text" id="setUpi" value="${escAdm(s.pay_upi_id || '')}" placeholder="e.g. priya@okaxis" autocapitalize="off" autocomplete="off"></div>
      <div class="form-group"><label>Name shown in the UPI app</label><input type="text" id="setUpiName" value="${escAdm(s.pay_upi_name || 'Resin Aura By Priya')}" maxlength="40"></div>
      <div style="margin:4px 0 14px">
        ${chk('setMUpi', m.upi, '📱 UPI', 'PhonePe / GPay / Paytm buttons open the customer’s app with the amount filled in. Needs your UPI ID above.')}
        ${chk('setMCod', m.cod, '💵 Cash on delivery', 'Customer pays when the order arrives.')}
        ${chk('setMBank', m.bank, '🏦 Bank transfer', 'Customer sees the bank details below.')}
      </div>
      <div class="form-group"><label>Bank details <span style="font-weight:400;color:var(--muted)">— shown when bank transfer is on</span></label><textarea id="setBank" placeholder="Account name:&#10;Account no.:&#10;IFSC:&#10;Bank / branch:" style="height:110px">${escAdm(s.pay_bank || '')}</textarea></div>
      <div class="form-group"><label>Cash-on-delivery message <span style="font-weight:400;color:var(--muted)">— optional</span></label><textarea id="setCod" placeholder="e.g. We’ll call to confirm before dispatch. Keep exact change ready.">${escAdm(s.pay_cod_note || '')}</textarea></div>
      <button class="btn-primary" data-act="savePayments" style="max-width:260px">Save payment settings</button></div>`)
  + card('📷 UPI QR codes', `<p style="font-size:13px;color:var(--muted);margin-bottom:16px">On a computer, customers see these QR codes to scan with their phone. Upload the QR from each app.</p>
      <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(190px,1fr));gap:16px" id="qrGrid"><div style="text-align:center;padding:20px;color:var(--muted)">⏳ Loading QR codes…</div></div>`)
  + card('📣 Shop announcement &amp; WhatsApp', `<div style="max-width:520px">
      <div class="form-group"><label>Announcement bar <span style="font-weight:400;color:var(--muted)">— leave empty to hide</span></label><input type="text" id="setAnn" value="${escAdm(s.store_announcement || '')}" maxlength="140" placeholder="e.g. 🎁 Free gift wrapping on every order this week!"></div>
      <div class="form-group"><label>WhatsApp number for orders &amp; chat <span style="font-weight:400;color:var(--muted)">— 10 digits</span></label><input type="tel" id="setWa" value="${escAdm(s.store_wa || '')}" maxlength="14" placeholder="9330392779"></div>
      <div class="form-group"><label>Coupon given for a high quiz score <span style="font-weight:400;color:var(--muted)">— must be a running coupon</span></label><input type="text" id="setQuiz" value="${escAdm(s.quiz_coupon == null ? 'QUIZWIN' : s.quiz_coupon)}" maxlength="20" placeholder="QUIZWIN" style="text-transform:uppercase"></div>
      <button class="btn-primary" data-act="saveStoreInfo" style="max-width:260px">Save</button></div>`)
  + renderBroadcastPanel()
  + card('🔑 Change admin password', `<div style="max-width:400px">
      <div class="form-group"><label>Current password</label><input type="password" id="currPass" autocomplete="current-password"></div>
      <div class="form-group"><label>New password</label><input type="password" id="newPass" placeholder="At least 8 characters" autocomplete="new-password"></div>
      <div class="form-group"><label>Confirm new password</label><input type="password" id="confPass" autocomplete="new-password"></div>
      <button class="btn-primary" data-act="changePassword">Update password</button></div>`)
  + card('🧹 Housekeeping', `<div style="display:flex;gap:10px;flex-wrap:wrap">
      <button class="btn-sm btn-edit" style="padding:9px 16px;font-size:13px" data-act="trimTraffic">Delete traffic data older than 90 days</button>
      <button class="btn-sm btn-danger" style="padding:9px 16px;font-size:13px" data-act="clearAllOrders">🗑 Clear ALL orders</button></div>
      <p style="font-size:12px;color:var(--muted);margin-top:10px">These can’t be undone.</p>`);
  loadQRGrid();
}
async function saveSettings(map) {
  const keys = Object.keys(map);
  await Promise.all(keys.map(k => DB.setSetting(k, map[k])));
  try { sessionStorage.removeItem('ra_settings_v1'); } catch (e) {}
}
ACT.savePayments = async (_, btn) => {
  const upi = $('setUpi').value.trim().toLowerCase();
  const methods = { upi: $('setMUpi').checked, cod: $('setMCod').checked, bank: $('setMBank').checked };
  if (upi && !/^[a-z0-9._-]{2,}@[a-z][a-z0-9.-]{1,}$/.test(upi)) { showToast('That UPI ID doesn’t look right (e.g. name@bank)', 'error'); return; }
  if (methods.upi && !upi) { showToast('Add your UPI ID, or turn UPI off', 'error'); return; }
  if (methods.bank && !$('setBank').value.trim()) { showToast('Add your bank details, or turn bank transfer off', 'error'); return; }
  if (!methods.upi && !methods.cod && !methods.bank) { showToast('Keep at least one payment method on', 'error'); return; }
  btn.disabled = true;
  try {
    await saveSettings({ pay_upi_id: upi, pay_upi_name: $('setUpiName').value.trim() || 'Resin Aura By Priya', pay_methods: JSON.stringify(methods), pay_bank: $('setBank').value.trim(), pay_cod_note: $('setCod').value.trim() });
    showToast('Payment settings saved ✓');
  } catch (e) { showToast('Error saving: ' + String(e.message).slice(0, 100), 'error'); }
  finally { btn.disabled = false; }
};
ACT.saveStoreInfo = async (_, btn) => {
  const wa = $('setWa').value.replace(/\D/g, '').slice(-10);
  if ($('setWa').value.trim() && wa.length !== 10) { showToast('WhatsApp number should be 10 digits', 'error'); return; }
  btn.disabled = true;
  try {
    await saveSettings({ store_announcement: $('setAnn').value.trim(), store_wa: wa, quiz_coupon: $('setQuiz').value.trim().toUpperCase() });
    showToast('Saved ✓');
  } catch (e) { showToast('Error saving: ' + String(e.message).slice(0, 100), 'error'); }
  finally { btn.disabled = false; }
};
async function loadQRGrid() {
  const QRS = [{ id: 'phonepe', label: 'PhonePe', color: '#5f259f' }, { id: 'gpay', label: 'Google Pay', color: '#1a73e8' }, { id: 'paytm', label: 'Paytm', color: '#002970' }];
  const grid = $('qrGrid'); if (!grid) return;
  grid.innerHTML = QRS.map(q => `
    <div style="background:var(--cream);border-radius:12px;padding:16px;text-align:center">
      <div style="font-weight:700;color:${q.color};margin-bottom:10px;font-size:14px">${q.label}</div>
      <div id="qr-wrap-${q.id}" style="width:130px;height:130px;margin:0 auto 12px;border-radius:10px;border:2px dashed #e0d0c0;display:flex;align-items:center;justify-content:center;overflow:hidden;background:#fff"><span style="font-size:12px;color:var(--muted)">No QR yet</span></div>
      <label style="display:inline-block;background:var(--amber);color:#fff;border-radius:8px;padding:8px 16px;font-size:12px;font-weight:600;cursor:pointer">📷 Upload QR
        <input type="file" accept="image/*" style="display:none" data-change="uploadQR" data-id="${q.id}"></label>
    </div>`).join('');
  for (const q of QRS) {
    try { const val = await DB.getQR(q.id); const w = $('qr-wrap-' + q.id); if (val && w) w.innerHTML = `<img src="${escAdm(val)}" style="width:100%;height:100%;object-fit:contain" alt="${q.label} QR">`; } catch (e) {}
  }
}
ACT.uploadQR = async (name, input) => {
  const f = input.files[0]; if (!f) return;
  try {
    let data = await shrinkImage(f, { max: 700, mime: 'image/png' });
    if (kbOf(data) > 300) data = await shrinkImage(f, { max: 700, quality: .92 });
    await DB.setQR(name, data);
    const w = $('qr-wrap-' + name); if (w) w.innerHTML = `<img src="${data}" style="width:100%;height:100%;object-fit:contain" alt="QR">`;
    try { sessionStorage.removeItem('ra_settings_v1'); } catch (e) {}
    showToast('QR saved ✓');
  } catch (err) { showToast('Could not save the QR', 'error'); }
  input.value = '';
};
ACT.changePassword = async () => {
  const curr = $('currPass').value, nw = $('newPass').value, conf = $('confPass').value;
  if (!curr || !nw || !conf) { showToast('Please fill all fields', 'error'); return; }
  if (!adminCreds && !(await loadAdminCreds())) { showToast('Could not reach the database', 'error'); return; }
  try { if (!(await verifyAdminPass(curr))) { showToast('Current password is incorrect', 'error'); return; } } catch (e) { showToast(e.message, 'error'); return; }
  if (nw.length < 8) { showToast('New password must be at least 8 characters', 'error'); return; }
  if (nw !== conf) { showToast('Passwords do not match', 'error'); return; }
  try {
    const stored = await hashAdminPw(nw, adminCreds.id).catch(() => nw);
    await DB.setSetting('admin_password', stored); adminCreds.password = stored;
    ['currPass', 'newPass', 'confPass'].forEach(i => $(i).value = '');
    showToast('Password updated ✓');
  } catch (e) { showToast('Error updating password', 'error'); }
};
ACT.clearAllOrders = async () => {
  if (!confirm('Delete ALL orders permanently? This cannot be undone!')) return;
  if (prompt('Type DELETE to confirm') !== 'DELETE') { showToast('Cancelled', 'info'); return; }
  try { await DB.deleteAllOrders(); allOrders = []; knownOrderIds.clear(); updatePendingBadge(); renderDashboard(); showToast('All orders cleared'); } catch (e) { showToast('Error clearing', 'error'); }
};
ACT.trimTraffic = async () => {
  if (!confirm('Delete traffic records older than 90 days?')) return;
  try { await sb('site_events?created_at=lt.' + encodeURIComponent(new Date(Date.now() - 90 * 864e5).toISOString()), { method: 'DELETE', prefer: 'return=minimal' }); showToast('Old traffic data deleted ✓'); }
  catch (e) { showToast(tableMissing(e) ? 'Traffic table not set up yet' : 'Error', 'error'); }
};

/* ══════════ boot ══════════ */
$('productModal').addEventListener('click', function (e) { if (e.target === this) closeProductModal(); });
$('orderModal').addEventListener('click', function (e) { if (e.target === this) closeOrderModal(); });
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') { closeProductModal(); closeOrderModal(); closeSidebar(); }
  if ((e.key === 'Enter' || e.key === ' ') && e.target.classList && e.target.classList.contains('nav-item') && e.target.getAttribute('role') === 'button') { e.preventDefault(); e.target.click(); }
});
document.addEventListener('visibilitychange', () => { if (!document.hidden && getAdminSess()) checkNewOrders(); });
