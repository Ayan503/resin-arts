// ═══════════════════════════════════════════
// MAIN.JS — Products, Cart, Checkout, Orders, Account
// (header / modals / toast / auth live in shell.js + auth.js)
// ═══════════════════════════════════════════
'use strict';

let allProducts = [], currentCat = 'all', currentSort = 'default', searchQ = '';
let currentOrder = null;            // { items, subtotal, title, isCart }
let appliedCoupon = null;           // { code, kind, amount, discount, freeShip }
let payMethod = 'upi';
let pendingOrderId = null;
let STORE = {};                     // admin-controlled settings (payments, announcement…)
let myOrdersCache = [];

const STEPS = ['Pending', 'Confirmed', 'Shipped', 'Delivered'];
const STEP_ICONS = { Pending: '🕐', Confirmed: '✅', Shipped: '🚚', Delivered: '🎉' };
const SELLER_WA = '919330392779';
const QR_DATA = [
  { id: 'phonepe', label: 'PhonePe', color: '#5f259f' },
  { id: 'gpay',    label: 'GPay',    color: '#1a73e8' },
  { id: 'paytm',   label: 'Paytm',   color: '#002970' },
];
let activeQR = 'phonepe';
const IS_TOUCH = matchMedia('(pointer:coarse)').matches || /Android|iPhone|iPad|iPod/i.test(navigator.userAgent);

/* ══════════════════════════════
   THEME
══════════════════════════════ */
const THEMES = {
  default: { '--amber': '#b9622b', '--amber-light': '#e6a074', '--amber-pale': '#fbe7d6', '--brown': '#4a3226', '--cream': '#fbf6ef', '--warm': '#f3e9dc', '--line': '#eadccb' },
  rose:    { '--amber': '#b0174f', '--amber-light': '#ee7aa4', '--amber-pale': '#fce4ec', '--brown': '#6a0d3b', '--cream': '#fdf1f5', '--warm': '#f9e1ea', '--line': '#f0d3de' },
  teal:    { '--amber': '#00796b', '--amber-light': '#4db6ac', '--amber-pale': '#def2ef', '--brown': '#07423a', '--cream': '#f0faf8', '--warm': '#dcefec', '--line': '#cfe5e1' },
  purple:  { '--amber': '#7b1fa2', '--amber-light': '#ce93d8', '--amber-pale': '#f3e5f5', '--brown': '#3f1260', '--cream': '#faf5ff', '--warm': '#efe3f5', '--line': '#e3d3ec' },
};
function applyTheme(name) {
  const t = THEMES[name] || THEMES.default;
  Object.entries(t).forEach(([k, v]) => document.documentElement.style.setProperty(k, v));
  saveTheme(name);
}
function initTheme() { applyTheme(getTheme()); }

/* ══════════════════════════════
   PRODUCTS
══════════════════════════════ */
function productSig(list) {
  return list.map(p => [p.id, p.name, p.price, p.category, p.description, JSON.stringify(p.variants || []), (p.image || '').length, (p.image || '').slice(-24)].join('|')).join('~');
}

async function maybeSeedProducts() {
  // Seed the sample catalogue only on the very first run — never again after the admin deletes products
  try {
    const flag = await DB.getSettings(['products_seeded']);
    if (flag.products_seeded === 'true') return false;
  } catch { return false; }
  await seedProducts();
  try { await DB.setSetting('products_seeded', 'true'); } catch {}
  return true;
}

async function seedProducts() {
  const list = [
    {name:"Resin Wall Clock",price:1800,category:"Home Décor",description:"Handcrafted resin wall clock with beautiful patterns. A perfect statement piece for your home.",image:"uploads/Resin_Wall_Clock.jpeg",variants:[]},
    {name:"Ocean Frame",price:1200,category:"Frames",description:"Stunning ocean-inspired resin photo frame with blue and gold leaf accents.",image:"uploads/Ocean frame.jpeg",variants:[]},
    {name:"Dried Flower Resin Frame",price:1500,category:"Frames",description:"Elegant frame with real dried flowers preserved in clear resin. A timeless piece of art.",image:"uploads/Dried Flower Resin Frame.jpeg",variants:[]},
    {name:"Resin Flower Frame",price:1400,category:"Frames",description:"Beautiful resin frame featuring delicate flower patterns. Perfect for gifting.",image:"uploads/Resin Flower frame.jpeg",variants:[]},
    {name:"Couple Frame",price:1600,category:"Frames",description:"A romantic resin couple frame — ideal wedding or anniversary gift.",image:"uploads/Couple frame.jpeg",variants:[]},
    {name:"Wedding Photo Frame",price:1800,category:"Frames",description:"Exquisite wedding photo frame with resin floral border.",image:"uploads/Wedding_Photo_Frame.jpeg",variants:[]},
    {name:"Birthday Frame",price:1300,category:"Frames",description:"Colourful birthday frame crafted with resin and glitter.",image:"uploads/Birthday frame.jpeg",variants:[]},
    {name:"Anniversary Frame",price:1500,category:"Frames",description:"Celebrate love with this anniversary resin frame, handcrafted with care.",image:"uploads/Anniversary.jpeg",variants:[]},
    {name:"Photo Frame",price:1100,category:"Frames",description:"Classic handmade resin photo frame with unique textures.",image:"uploads/Photo frame.jpeg",variants:[]},
    {name:"Bracelet",price:650,category:"Jewellery",description:"Lightweight resin bracelet with floral inclusions. Elegant and unique.",image:"uploads/Bracelet.jpeg",variants:[]},
    {name:"Bracelet (Gold Leaf)",price:750,category:"Jewellery",description:"Handmade resin bracelet with shimmer gold leaf inclusions.",image:"uploads/Bracelet1.jpeg",variants:[]},
    {name:"Bracelet (Floral)",price:700,category:"Jewellery",description:"Delicate resin bracelet featuring preserved flower petals.",image:"uploads/Bracelet2.jpeg",variants:[]},
    {name:"Bangles",price:800,category:"Jewellery",description:"Set of handmade resin bangles in vibrant colours.",image:"uploads/Bangles.jpeg",variants:[]},
    {name:"Earrings",price:550,category:"Jewellery",description:"Lightweight resin drop earrings with flower inclusions.",image:"uploads/Earrings.jpeg",variants:[]},
    {name:"Earrings (Coloured)",price:600,category:"Jewellery",description:"Vibrant handmade resin earrings with multi-colour swirls.",image:"uploads/Earrings1.jpeg",variants:[]},
    {name:"Resin Pendant",price:700,category:"Jewellery",description:"Beautifully crafted resin pendant with floral design.",image:"uploads/Resin Pendant.jpeg",variants:[]},
    {name:"Pendent",price:650,category:"Jewellery",description:"Handmade resin pendant with unique abstract design.",image:"uploads/pendent.jpeg",variants:[]},
    {name:"Ring",price:500,category:"Jewellery",description:"Handcrafted resin ring with floral inclusion. Adjustable.",image:"uploads/Ring.jpeg",variants:[]},
    {name:"Name Keychain",price:400,category:"Keychains",description:"Personalised resin keychain with your name.",image:"uploads/Name keychain.jpeg",variants:[]},
    {name:"Resin Letter Keychain",price:450,category:"Keychains",description:"Handmade resin initial letter keychain.",image:"uploads/Resin Letter Keychain.jpeg",variants:[]},
    {name:"Key Holder",price:600,category:"Home Décor",description:"Resin wall key holder with multiple hooks.",image:"uploads/Key holder.jpeg",variants:[]},
    {name:"Resin Tray",price:1200,category:"Home Décor",description:"Elegant resin serving tray with marble-like swirl pattern.",image:"uploads/Resin Tray.jpeg",variants:[]},
    {name:"Coaster",price:700,category:"Home Décor",description:"Set of resin coasters with floral and marble patterns.",image:"uploads/Coaster.jpeg",variants:[]},
    {name:"Pen Stand",price:800,category:"Home Décor",description:"Handmade resin pen stand with elegant design.",image:"uploads/Pen stand.jpeg",variants:[]},
    {name:"Ashtray",price:900,category:"Home Décor",description:"Unique handcrafted resin ashtray.",image:"uploads/Ashtray.jpeg",variants:[]},
    {name:"Resin Table Top",price:3500,category:"Home Décor",description:"Premium resin table top with stunning geode-like design.",image:"uploads/Resin table top.jpeg",variants:[]},
    {name:"Resin Initial Letters",price:600,category:"Home Décor",description:"Decorative resin initial letters. Personalised and beautiful.",image:"uploads/Resin Initial Letters.jpeg",variants:[]},
    {name:"Name Plate",price:850,category:"Home Décor",description:"Custom resin name plate for your home or office.",image:"uploads/Name plate.jpeg",variants:[]},
    {name:"Gold Leaf Resin",price:2200,category:"Home Décor",description:"Premium gold leaf resin art piece.",image:"uploads/Gold leaf resin.jpeg",variants:[]},
    {name:"Book Mark",price:199,category:"Gifts",description:"Handmade resin bookmark with floral design. Perfect for book lovers.",image:"uploads/Book mark.jpeg",variants:[{label:"Normal",price:199},{label:"With Tassel",price:249}]},
  ];
  for (const p of list) { try { await DB.addProduct(p); } catch(e) {} }
}


/* ══════════════════════════════
   CATALOGUE: categories · search · sort · render
══════════════════════════════ */
const catOf = (p) => (p.category || 'Other').trim() || 'Other';
const priceOf = (p) => { const v = p.variants || []; return v.length ? Math.min(...v.map(x => +x.price || 0)) : (+p.price || 0); };

function buildCatBar() {
  const counts = {};
  allProducts.forEach(p => counts[catOf(p)] = (counts[catOf(p)] || 0) + 1);
  const cats = ['all', ...Object.keys(counts)];
  if (!cats.includes(currentCat)) currentCat = 'all';
  $id('catBar').innerHTML = cats.map(c =>
    `<button class="cat-btn${c === currentCat ? ' active' : ''}" role="tab" aria-selected="${c === currentCat}" data-cat="${esc(c)}">${c === 'all' ? 'All' : esc(c)}<span class="cnt">${c === 'all' ? allProducts.length : counts[c]}</span></button>`
  ).join('');
}

function visibleProducts() {
  let list = allProducts.slice();
  if (currentCat !== 'all') list = list.filter(p => catOf(p) === currentCat);
  const q = searchQ.trim().toLowerCase();
  if (q) {
    const words = q.split(/\s+/);
    list = list.filter(p => {
      const hay = (p.name + ' ' + (p.description || '') + ' ' + catOf(p)).toLowerCase();
      return words.every(w => hay.includes(w));
    });
  }
  switch (currentSort) {
    case 'new':  list.sort((a, b) => b.id - a.id); break;
    case 'old':  list.sort((a, b) => a.id - b.id); break;
    case 'low':  list.sort((a, b) => priceOf(a) - priceOf(b)); break;
    case 'high': list.sort((a, b) => priceOf(b) - priceOf(a)); break;
    case 'az':   list.sort((a, b) => a.name.localeCompare(b.name)); break;
  }
  return list;
}

function renderProducts() {
  const list = visibleProducts();
  const grid = $id('productsGrid');
  $id('sectionTitle').textContent = currentCat === 'all' ? 'All products' : currentCat;
  $id('resultCount').textContent = list.length ? `${list.length} ${list.length === 1 ? 'item' : 'items'}${searchQ ? ' for “' + searchQ.trim() + '”' : ''}` : '';
  $id('searchClear').classList.toggle('show', !!searchQ);
  if (!list.length) {
    grid.innerHTML = `<div class="no-products"><div style="font-size:44px;margin-bottom:10px">🔍</div>
      <p>${allProducts.length ? 'No products match your search.' : 'No products to show yet.'}</p>
      ${allProducts.length ? '<button onclick="resetFilters()">Clear filters</button>' : ''}
      <p style="margin-top:14px;font-size:13px">Looking for something special? <a style="color:var(--amber);font-weight:600" href="https://wa.me/${SELLER_WA}?text=${encodeURIComponent('Hi Priya! I am looking for a custom piece' + (searchQ ? ': ' + searchQ : '') )}" target="_blank" rel="noopener">Ask us on WhatsApp</a></p></div>`;
    return;
  }
  grid.innerHTML = list.map((p, i) => {
    const vars = p.variants || [];
    const priceHtml = vars.length ? `<span class="price-from">from</span>${fmtINR(priceOf(p))}` : fmtINR(p.price);
    return `<article class="product-card" data-id="${p.id}" tabindex="0" role="button" aria-label="${esc(p.name)}, ${vars.length ? 'from ' : ''}${fmtINR(priceOf(p))}" style="animation-delay:${Math.min(i, 12) * 0.035}s">
      <div class="product-img-wrap">
        ${p.image ? `<img class="product-img" src="${esc(safeImg(p.image))}" alt="${esc(p.name)}" width="400" height="500" loading="${i < 4 ? 'eager' : 'lazy'}" decoding="async" onerror="this.style.visibility='hidden'">` : ''}
        <span class="product-cat-tag">${esc(catOf(p))}</span>
        ${vars.length > 1 ? `<span class="variant-tag">${vars.length} options</span>` : ''}
      </div>
      <div class="product-info">
        <div class="product-name">${esc(p.name)}</div>
        <div class="product-desc">${esc(p.description || '')}</div>
        <div class="product-footer">
          <span class="product-price">${priceHtml}</span>
          <button class="btn-cart" data-add="${p.id}" aria-label="Add ${esc(p.name)} to cart">＋ Add</button>
        </div>
      </div>
    </article>`;
  }).join('');
}

function resetFilters() {
  currentCat = 'all'; searchQ = ''; currentSort = 'default';
  $id('searchInput').value = ''; $id('sortSelect').value = 'default';
  buildCatBar(); renderProducts();
}

function wireCatalogueEvents() {
  $id('catBar').addEventListener('click', (e) => {
    const b = e.target.closest('.cat-btn'); if (!b) return;
    currentCat = b.dataset.cat; buildCatBar(); renderProducts();
    b.scrollIntoView({ inline: 'center', block: 'nearest', behavior: 'smooth' });
  });
  $id('productsGrid').addEventListener('click', (e) => {
    const add = e.target.closest('[data-add]');
    if (add) { e.stopPropagation(); quickAdd(+add.dataset.add); return; }
    const card = e.target.closest('.product-card'); if (card) openDetail(+card.dataset.id);
  });
  $id('productsGrid').addEventListener('keydown', (e) => {
    if ((e.key === 'Enter' || e.key === ' ') && e.target.classList.contains('product-card')) { e.preventDefault(); openDetail(+e.target.dataset.id); }
  });
  const si = $id('searchInput');
  si.addEventListener('input', debounce(() => { searchQ = si.value; renderProducts(); }, 150));
  si.addEventListener('keydown', (e) => { if (e.key === 'Escape') { si.value = ''; searchQ = ''; renderProducts(); } });
  $id('searchClear').addEventListener('click', () => { si.value = ''; searchQ = ''; renderProducts(); si.focus(); });
  $id('sortSelect').addEventListener('change', (e) => { currentSort = e.target.value; renderProducts(); });
}

/* structured data so Google can understand the catalogue */
function updateProductSchema() {
  try {
    const abs = (s) => /^https?:/i.test(s) ? s : new URL(encodeURI(s), location.href).href;
    const items = allProducts.filter(p => p.image && !String(p.image).startsWith('data:')).slice(0, 50).map((p, i) => ({
      '@type': 'ListItem', position: i + 1,
      item: { '@type': 'Product', name: p.name, description: p.description || p.name, image: abs(p.image), category: catOf(p),
        offers: { '@type': 'Offer', priceCurrency: 'INR', price: String(priceOf(p)), availability: 'https://schema.org/InStock', url: location.origin + location.pathname + '?p=' + p.id } },
    }));
    if (!items.length) return;
    let s = $id('ld-products');
    if (!s) { s = document.createElement('script'); s.type = 'application/ld+json'; s.id = 'ld-products'; document.head.appendChild(s); }
    s.textContent = JSON.stringify({ '@context': 'https://schema.org', '@type': 'ItemList', itemListElement: items });
  } catch (e) { /* non-critical */ }
}

/* ══════════════════════════════
   PRODUCT DETAIL MODAL
══════════════════════════════ */
let detailId = null;
function openDetail(id) {
  const p = allProducts.find(x => x.id === id); if (!p) return;
  detailId = id;
  const vars = p.variants || [];
  $id('detailModalBox').innerHTML = `
    <div class="modal-head"><div class="detail-tags"><span class="detail-tag">${esc(catOf(p))}</span><span class="detail-tag teal">Made to order</span></div>
      <button class="btn-close" onclick="closeDetail()" aria-label="Close">×</button></div>
    <div class="product-detail-grid">
      ${p.image ? `<img class="product-detail-img" src="${esc(safeImg(p.image))}" alt="${esc(p.name)}" onerror="this.style.visibility='hidden'">` : '<div class="product-detail-img"></div>'}
      <div class="product-detail-info">
        <h2 class="product-detail-name">${esc(p.name)}</h2>
        <div class="product-detail-price" id="dPrice">${fmtINR(vars.length ? vars[0].price : p.price)}</div>
        <div class="product-detail-desc">${esc(p.description || '')}</div>
        ${vars.length ? `<div class="variant-section"><div class="variant-label">Choose an option</div>
          <div class="variant-options" id="variantOpts">
            ${vars.map((v, i) => `<button class="variant-btn${i === 0 ? ' selected' : ''}" data-vi="${i}" onclick="pickVariant(${i})"><span class="v-name">${esc(v.label)}</span><span class="v-price">${fmtINR(v.price)}</span></button>`).join('')}
          </div></div>` : ''}
        <div class="detail-actions">
          <button class="btn-buynow" onclick="buyNowFromDetail(${p.id})">Buy now</button>
          <button class="btn-addcart-detail" onclick="addToCartFromDetail(${p.id})">Add to cart 🛒</button>
          <div class="detail-share"><button onclick="shareProduct(${p.id},'copy')">🔗 Copy link</button><button onclick="shareProduct(${p.id},'wa')">💬 Share</button><button onclick="askAbout(${p.id})">❓ Ask</button></div>
        </div>
      </div>
    </div>`;
  $id('detailModal').classList.add('show');
  $id('overlay').classList.add('show');
  try { history.replaceState(null, '', '?p=' + id); } catch {}
  trackEvent('product', id);
}
function selectedVariantIdx() { const s = document.querySelector('#variantOpts .variant-btn.selected'); return s ? +s.dataset.vi : 0; }
function getDetailVariant(pid) {
  const p = allProducts.find(x => x.id === pid); const vars = (p && p.variants) || [];
  return vars.length ? vars[selectedVariantIdx()] || vars[0] : null;
}
function pickVariant(i) {
  document.querySelectorAll('#variantOpts .variant-btn').forEach(b => b.classList.toggle('selected', +b.dataset.vi === i));
  const p = allProducts.find(x => x.id === detailId); if (p) $id('dPrice').textContent = fmtINR(p.variants[i].price);
}
function productUrl(id) { return location.origin + location.pathname + '?p=' + id; }
async function shareProduct(id, how) {
  const p = allProducts.find(x => x.id === id); if (!p) return;
  const url = productUrl(id);
  if (how === 'copy') { showToast((await copyText(url)) ? 'Link copied ✓' : 'Could not copy', 'info'); return; }
  const text = `Look at this handmade resin piece — ${p.name} (${fmtINR(priceOf(p))}) from Resin Aura By Priya Chakraborty:\n${url}`;
  if (navigator.share && IS_TOUCH) { try { await navigator.share({ title: p.name, text, url }); return; } catch (e) { if (e && e.name === 'AbortError') return; } }
  window.open('https://wa.me/?text=' + encodeURIComponent(text), '_blank', 'noopener');
}
function askAbout(id) {
  const p = allProducts.find(x => x.id === id); if (!p) return;
  trackEvent('click', 'ask-' + id);
  window.open(`https://wa.me/${SELLER_WA}?text=` + encodeURIComponent(`Hi Priya! I have a question about "${p.name}" ${productUrl(id)}`), '_blank', 'noopener');
}
function buyNowFromDetail(pid) {
  const p = allProducts.find(x => x.id === pid); if (!p) return;
  const v = getDetailVariant(pid);
  closeDetail();
  startCheckout({ isCart: false, title: p.name, items: [{ name: p.name, variant: v ? v.label : null, price: v ? +v.price : +p.price, qty: 1 }] });
}
function addToCartFromDetail(pid) {
  addToCart(pid, getDetailVariant(pid));
  closeDetail();
}
function closeDetail() {
  $id('detailModal').classList.remove('show');
  if (!document.querySelector('.modal-overlay.show, .drawer.show')) $id('overlay').classList.remove('show');
  if (detailId != null) { try { history.replaceState(null, '', location.pathname); } catch {} detailId = null; }
}

/* ══════════════════════════════
   CART  (prices are always re-read from the live catalogue)
══════════════════════════════ */
function cartKey(id, variantLabel) { return `${id}_${variantLabel || 'default'}`; }

function syncCart() {
  // drop items whose product/variant was removed, refresh prices that the admin changed
  if (!allProducts.length) return { removed: 0, repriced: 0 };
  let cart = getCart(), removed = 0, repriced = 0;
  cart = cart.filter(c => {
    const p = allProducts.find(x => x.id === c.id);
    if (!p) { removed++; return false; }
    const vars = p.variants || [];
    if (c.variantLabel) {
      const v = vars.find(x => x.label === c.variantLabel);
      if (!v) { removed++; return false; }
      if (+v.price !== +c.price) { c.price = +v.price; repriced++; }
    } else {
      const base = vars.length === 1 ? +vars[0].price : +p.price;
      if (!vars.length || vars.length === 1) { if (base !== +c.price) { c.price = base; repriced++; } }
      else { removed++; return false; }
    }
    c.qty = Math.max(1, Math.min(20, c.qty | 0));
    return true;
  });
  saveCart(cart); updateCartBadge();
  return { removed, repriced };
}

function quickAdd(id) {
  const p = allProducts.find(x => x.id === id); if (!p) return;
  const vars = p.variants || [];
  if (vars.length > 1) { openDetail(id); showToast('Please choose an option 👆', 'info'); return; }
  addToCart(id, vars.length === 1 ? vars[0] : null);
}

function addToCart(id, variant = null) {
  const p = allProducts.find(x => x.id === id); if (!p) return;
  const cart = getCart();
  const key = cartKey(id, variant && variant.label);
  const ex = cart.find(c => c.key === key);
  if (ex) { if (ex.qty >= 20) { showToast('Maximum 20 of one item per order', 'info'); return; } ex.qty++; }
  else cart.push({ key, id, qty: 1, variantLabel: variant ? variant.label : null, price: variant ? +variant.price : +p.price });
  saveCart(cart); updateCartBadge();
  showToast(`${p.name}${variant ? ' (' + variant.label + ')' : ''} added to cart`);
  trackEvent('cart', id);
}

function openCart() {
  const s = syncCart();
  renderCart();
  if (s.removed) showToast('Some items are no longer available and were removed', 'info');
  else if (s.repriced) showToast('Prices were updated in your cart', 'info');
  $id('cartDrawer').classList.add('show');
  $id('overlay').classList.add('show');
}
function closeCart() {
  $id('cartDrawer').classList.remove('show');
  if (!document.querySelector('.modal-overlay.show')) $id('overlay').classList.remove('show');
}

function renderCart() {
  const cart = getCart();
  const body = $id('cartBody'), footer = $id('cartFooter');
  if (!cart.length) {
    body.innerHTML = `<div class="cart-empty"><div class="empty-icon">🛒</div><p>Your cart is empty</p><button onclick="closeCart();document.getElementById('shop').scrollIntoView()">Start shopping</button></div>`;
    footer.style.display = 'none'; return;
  }
  let total = 0;
  body.innerHTML = cart.map(c => {
    const p = allProducts.find(x => x.id === c.id); if (!p) return '';
    total += c.price * c.qty;
    return `<div class="cart-item">
      ${p.image ? `<img class="cart-item-img" src="${esc(safeImg(p.image))}" alt="" onerror="this.style.visibility='hidden'">` : '<div class="cart-item-img"></div>'}
      <div class="cart-item-info">
        <div class="cart-item-name">${esc(p.name)}</div>
        ${c.variantLabel ? `<div class="cart-item-variant">${esc(c.variantLabel)}</div>` : ''}
        <div class="cart-item-price">${fmtINR(c.price)} each</div>
        <div style="display:flex;align-items:flex-end">
          <div class="cart-item-qty">
            <button class="qty-btn" onclick="changeQty('${jsq(c.key)}',-1)" aria-label="Decrease quantity">−</button>
            <span class="qty-num">${c.qty}</span>
            <button class="qty-btn" onclick="changeQty('${jsq(c.key)}',1)" aria-label="Increase quantity">+</button>
          </div>
          <div class="cart-line-total">${fmtINR(c.price * c.qty)}</div>
        </div>
      </div>
      <button class="btn-remove" onclick="rmCart('${jsq(c.key)}')" aria-label="Remove ${esc(p.name)}">🗑</button>
    </div>`;
  }).join('');
  $id('cartTotal').textContent = fmtINR(total);
  footer.style.display = 'block';
}
function changeQty(k, d) {
  const key = unjsq(k);
  let cart = getCart(); const item = cart.find(c => c.key === key); if (!item) return;
  item.qty = Math.min(20, item.qty + d);
  if (item.qty <= 0) cart = cart.filter(c => c.key !== key);
  saveCart(cart); updateCartBadge(); renderCart();
}
function rmCart(k) { const key = unjsq(k); saveCart(getCart().filter(c => c.key !== key)); updateCartBadge(); renderCart(); }

function checkoutCart() {
  const s = syncCart();
  const cart = getCart(); if (!cart.length) { renderCart(); return; }
  const items = cart.map(c => {
    const p = allProducts.find(x => x.id === c.id);
    return { name: p.name, variant: c.variantLabel || null, price: +c.price, qty: c.qty };
  });
  closeCart();
  startCheckout({ isCart: true, title: 'Cart order', items });
}

/* ══════════════════════════════
   CHECKOUT
══════════════════════════════ */
const newOrderId = () => 'ORD' + Date.now();
const subtotalOf = (items) => items.reduce((s, i) => s + i.price * i.qty, 0);

function totals() {
  const subtotal = currentOrder.subtotal;
  const discount = appliedCoupon ? Math.min(appliedCoupon.discount, subtotal) : 0;
  return { subtotal, discount, total: Math.max(0, subtotal - discount) };
}

async function startCheckout(o) {
  currentOrder = { ...o, subtotal: subtotalOf(o.items) };
  appliedCoupon = null;
  pendingOrderId = newOrderId();
  if (!STORE._loaded) STORE = { ...(await getStoreSettings()), _loaded: true };
  const m = payMethods(STORE);
  payMethod = m.upi ? 'upi' : m.cod ? 'cod' : m.bank ? 'bank' : 'cod';
  renderCheckout();
  $id('orderModal').classList.add('show');
  $id('orderModalBox').scrollTop = 0;
  trackEvent('checkout');
}

function renderCheckout() {
  const s = getSession();
  let last = {}; try { last = JSON.parse(localStorage.getItem('ra_last_addr')) || {}; } catch {}
  $id('orderModalBox').innerHTML = `
    <div class="modal-head"><h2>Checkout</h2><button class="btn-close" onclick="closeOrder()" aria-label="Close">×</button></div>
    <div class="modal-product-name">${esc(currentOrder.title)}</div>
    <div id="coSummary"></div>
    <div class="delivery-notice">🚚 <strong>Delivery charges are not included.</strong> We confirm them with you, based on your location, before dispatch.</div>

    <div class="co-title">Your details</div>
    ${s ? `<div class="autofill-note">✅ Logged in as <strong>${esc(s.name)}</strong> — details filled in for you.</div>` : `<div class="autofill-note" style="background:var(--amber-pale);color:var(--brown)">Have an account? <button onclick="openAuth()" style="background:none;border:none;color:var(--amber);font-weight:700;text-decoration:underline">Login</button> to track this order later.</div>`}
    <div class="form-row">
      <div class="form-group"><label for="oName">Name *</label><input type="text" id="oName" value="${esc(s ? s.name : '')}" placeholder="Full name" autocomplete="name"><div class="field-error" id="eName"></div></div>
      <div class="form-group"><label for="oPhone">Mobile number *</label><input type="tel" id="oPhone" value="${esc(s?.phone || '')}" placeholder="10-digit number" autocomplete="tel" inputmode="numeric"><div class="field-error" id="ePhone"></div></div>
    </div>
    <div class="form-group"><label for="oEmail">Email <span class="opt">(optional — for order tracking)</span></label><input type="email" id="oEmail" value="${esc(s?.email || '')}" placeholder="you@email.com" autocomplete="email" inputmode="email"><div class="field-error" id="eEmail"></div></div>
    <div class="form-group"><label for="oAddress">Delivery address *</label><textarea id="oAddress" placeholder="House / flat, street, area, city" autocomplete="street-address">${esc(last.address || '')}</textarea><div class="field-error" id="eAddress"></div></div>
    <div class="form-row">
      <div class="form-group"><label for="oPin">PIN code *</label><input type="text" id="oPin" value="${esc(last.pin || '')}" placeholder="6 digits" maxlength="6" inputmode="numeric" autocomplete="postal-code"><div class="field-error" id="ePin"></div></div>
      <div class="form-group"><label for="oNote">Custom details <span class="opt">(optional)</span></label><input type="text" id="oNote" placeholder="Name text, colour, size…"></div>
    </div>

    <div class="co-title">Payment</div>
    <div class="pay-methods" id="payMethods"></div>
    <div id="payPanel"></div>

    <div class="form-error" id="coErr" role="alert"></div>
    <div class="modal-actions">
      <button class="btn-cancel" onclick="closeOrder()">Cancel</button>
      <button class="btn-place-order" id="placeBtn" onclick="placeOrder()"></button>
    </div>
    <p style="font-size:11.5px;color:var(--muted);text-align:center;margin-top:12px;line-height:1.5">By placing the order you agree we may contact you on the number above to confirm details.</p>`;
  refreshSummary(); refreshPay();
  let pre = ''; try { pre = sessionStorage.getItem('ra_coupon') || ''; } catch {}
  if (pre && $id('coCoupon') && !appliedCoupon) { $id('coCoupon').value = pre; applyCoupon(); }
  $id('oPhone').addEventListener('input', e => { e.target.value = e.target.value.replace(/[^\d+\s-]/g, ''); });
  $id('oPin').addEventListener('input', e => { e.target.value = e.target.value.replace(/\D/g, '').slice(0, 6); });
}

function refreshSummary() {
  const t = totals();
  const rows = currentOrder.items.map(i =>
    `<div class="order-summary-row"><span>${esc(i.name)}${i.variant ? ' (' + esc(i.variant) + ')' : ''} × ${i.qty}</span><span>${fmtINR(i.price * i.qty)}</span></div>`).join('');
  $id('coSummary').innerHTML = `
    <div class="order-summary">${rows}
      ${t.discount ? `<div class="order-summary-row"><span>Subtotal</span><span>${fmtINR(t.subtotal)}</span></div>
        <div class="order-summary-row discount"><span>Coupon ${esc(appliedCoupon.code)}</span><span>− ${fmtINR(t.discount)}</span></div>` : ''}
      ${appliedCoupon && appliedCoupon.freeShip ? `<div class="order-summary-row discount"><span>🚚 Free delivery (${esc(appliedCoupon.code)})</span><span>FREE</span></div>` : ''}
      <div class="order-summary-row total"><span>Total to pay</span><span>${fmtINR(t.total)}</span></div>
    </div>
    ${appliedCoupon
      ? `<div style="margin-bottom:14px"><span class="coupon-chip">🏷️ ${esc(appliedCoupon.code)} applied <button onclick="removeCoupon()" aria-label="Remove coupon">✕</button></span></div>`
      : `<div class="coupon-box"><input type="text" id="coCoupon" placeholder="Have a coupon code?" maxlength="20" autocapitalize="characters" autocomplete="off" onkeydown="if(event.key==='Enter'){event.preventDefault();applyCoupon()}"><button onclick="applyCoupon()" id="couponBtn">Apply</button></div>
         <div class="coupon-msg" id="couponMsg"></div>`}`;
  const b = $id('placeBtn'); if (b && !b.disabled) b.textContent = `Place order · ${fmtINR(t.total)}`;
}

async function applyCoupon() {
  const input = $id('coCoupon'); const msg = $id('couponMsg');
  const code = (input?.value || '').trim().toUpperCase();
  const say = (t, ok) => { msg.textContent = t; msg.className = 'coupon-msg ' + (ok ? 'ok' : 'err'); };
  if (!code) return say('Enter a coupon code first.', false);
  $id('couponBtn').disabled = true; say('Checking…', true);
  try {
    const c = await DB.getCoupon(code);
    const sub = currentOrder.subtotal;
    if (!c || !c.active) throw new Error('This code isn’t valid or is no longer running.');
    if (c.expires_at && new Date(c.expires_at) < new Date()) throw new Error('This offer has expired.');
    if (c.max_uses && (c.used_count || 0) >= c.max_uses) throw new Error('This offer has been fully claimed.');
    if (c.min_order && sub < +c.min_order) throw new Error(`Add ${fmtINR(+c.min_order - sub)} more to use this code (minimum order ${fmtINR(c.min_order)}).`);
    let discount = 0, freeShip = false;
    if (c.kind === 'percent') { discount = Math.floor(sub * (+c.amount) / 100); if (c.max_discount) discount = Math.min(discount, +c.max_discount); }
    else if (c.kind === 'flat') discount = Math.min(+c.amount, sub);
    else if (c.kind === 'freeship') freeShip = true;
    appliedCoupon = { code: c.code, kind: c.kind, amount: +c.amount, discount, freeShip };
    try { sessionStorage.removeItem('ra_coupon'); } catch {}
    refreshSummary(); refreshPay();
    showToast(freeShip ? 'Free delivery applied 🚚' : `You saved ${fmtINR(discount)} 🎉`);
  } catch (e) {
    const m = String(e.message || '');
    say(/coupons|relation|42P01|PGRST205/i.test(m) ? 'Offers are not available right now.' : m, false);
    $id('couponBtn') && ($id('couponBtn').disabled = false);
  }
}
function removeCoupon() { appliedCoupon = null; refreshSummary(); refreshPay(); }

/* ── payment methods ── */
function refreshPay() {
  const m = payMethods(STORE);
  const t = totals();
  const list = [
    m.upi  && { id: 'upi',  ic: '📱', t: 'Pay with UPI',          s: 'PhonePe, GPay, Paytm or any UPI app' },
    m.cod  && { id: 'cod',  ic: '💵', t: 'Pay on delivery',        s: 'Pay when your order reaches you' },
    m.bank && { id: 'bank', ic: '🏦', t: 'Bank transfer (NEFT/IMPS)', s: 'Transfer to our bank account' },
  ].filter(Boolean);
  if (!list.length) list.push({ id: 'cod', ic: '💵', t: 'Pay on delivery', s: 'Pay when your order reaches you' });
  if (!list.some(x => x.id === payMethod)) payMethod = list[0].id;
  $id('payMethods').innerHTML = list.map(x => `<button type="button" class="pay-method${x.id === payMethod ? ' active' : ''}" onclick="setPayMethod('${x.id}')" aria-pressed="${x.id === payMethod}">
      <span class="pm-ic">${x.ic}</span><span><div class="pm-t">${x.t}</div><div class="pm-s">${x.s}</div></span><span class="pm-radio"></span></button>`).join('');

  const keepUtr = $id('oUTR') ? $id('oUTR').value : '';
  let html = '';
  if (t.total <= 0) {
    html = `<div class="pay-panel"><div class="pay-help">🎉 Nothing to pay — your coupon covers the full amount.</div></div>`;
  } else if (payMethod === 'upi') {
    const vpa = (STORE.pay_upi_id || '').trim();
    const link = (scheme) => upiLink(scheme, vpa, t.total);
    html = `<div class="pay-panel">
      ${vpa && IS_TOUCH ? `<div class="pay-help" style="margin-bottom:10px">Tap your UPI app — the amount <strong>${fmtINR(t.total)}</strong> is filled in for you:</div>
      <div class="upi-apps">
        <a class="upi-app phonepe" href="${esc(link('phonepe://pay'))}" onclick="trackEvent('click','upi-phonepe')">PhonePe</a>
        <a class="upi-app gpay" href="${esc(link('tez://upi/pay'))}" onclick="trackEvent('click','upi-gpay')">Google Pay</a>
        <a class="upi-app paytm" href="${esc(link('paytmmp://pay'))}" onclick="trackEvent('click','upi-paytm')">Paytm</a>
        <a class="upi-app any" href="${esc(link('upi://pay'))}" onclick="trackEvent('click','upi-any')">Other UPI app</a>
      </div>` : ''}
      ${vpa ? `<div class="upi-id-row"><span style="font-size:12px;color:var(--muted)">UPI ID</span><code>${esc(vpa)}</code><button type="button" onclick="copyUpi()">Copy</button></div>` : ''}
      ${IS_TOUCH && vpa
        ? `<details style="margin-bottom:10px"><summary style="cursor:pointer;font-size:13px;font-weight:600;color:var(--brown);padding:4px 0">Show QR code instead</summary><div style="padding-top:10px">${qrBlock()}</div></details>`
        : qrBlock()}
      <div class="utr-note">After paying ${fmtINR(t.total)}, enter the transaction ID (UTR) below. It’s optional — you can also send it later on WhatsApp.</div>
      <div class="form-group" style="margin:10px 0 0"><label for="oUTR">UTR / transaction ID <span class="opt">(optional)</span></label>
        <input type="text" id="oUTR" value="${esc(keepUtr)}" placeholder="e.g. 412345678901" autocomplete="off" autocapitalize="characters"><div class="field-error" id="eUtr"></div></div>
      ${vpa ? '' : '<div class="pay-help" style="margin-top:8px">ℹ️ Scan the QR with any UPI app to pay.</div>'}
      <div class="pay-help" style="margin-top:8px">If the UPI app shows an error, copy the UPI ID and pay manually — your order is still saved.</div>
    </div>`;
  } else if (payMethod === 'cod') {
    const note = (STORE.pay_cod_note || '').trim() || 'Pay in cash or by UPI when your order is delivered. We will confirm your order on call / WhatsApp within 24 hours. An advance is not mandatory.';
    html = `<div class="pay-panel"><div class="pay-help">${esc(note)}</div></div>`;
  } else if (payMethod === 'bank') {
    const bank = (STORE.pay_bank || '').trim();
    html = `<div class="pay-panel">
      ${bank ? `<div class="bank-box">${esc(bank)}</div>` : '<div class="pay-help">Bank details will be shared on WhatsApp after you place the order.</div>'}
      <div class="form-group" style="margin:12px 0 0"><label for="oUTR">Transfer reference / UTR <span class="opt">(optional)</span></label>
        <input type="text" id="oUTR" value="${esc(keepUtr)}" placeholder="Reference number" autocomplete="off"><div class="field-error" id="eUtr"></div></div>
      <div class="pay-help" style="margin-top:8px">Amount to transfer: <strong>${fmtINR(t.total)}</strong>. Mention order ID <strong>${esc(pendingOrderId)}</strong> as the remark.</div>
    </div>`;
  }
  $id('payPanel').innerHTML = html;
  if (payMethod === 'upi' && t.total > 0) loadQR(activeQR);
  const b = $id('placeBtn'); if (b && !b.disabled) b.textContent = `Place order · ${fmtINR(t.total)}`;
}
function setPayMethod(id) { payMethod = id; refreshPay(); }

function upiLink(scheme, vpa, amount) {
  const q = new URLSearchParams({ pa: vpa, pn: (STORE.pay_upi_name || 'Resin Aura').trim(), am: Number(amount).toFixed(2), cu: 'INR', tn: 'Order ' + pendingOrderId });
  return scheme + '?' + q.toString();
}
async function copyUpi() { showToast((await copyText((STORE.pay_upi_id || '').trim())) ? 'UPI ID copied ✓' : 'Could not copy', 'info'); }

/* QR codes (uploaded by admin; GPay falls back to the bundled qr/gpay.png) */
const qrCache = {};
async function getQRImage(name) {
  if (qrCache[name] !== undefined) return qrCache[name];
  let val = null;
  try { val = await DB.getQR(name); } catch {}
  qrCache[name] = val || (name === 'gpay' ? 'qr/gpay.png' : null);
  return qrCache[name];
}
function qrBlock() {
  return `<div class="qr-tabs">${QR_DATA.map(q => `<button type="button" class="qr-tab${q.id === activeQR ? ' active' : ''}" onclick="switchQR('${q.id}')">${q.label}</button>`).join('')}</div>
    <div class="qr-display" id="qrDisplay"><div class="qr-placeholder"><div style="font-size:30px">⏳</div>Loading QR…</div></div>`;
}
async function loadQR(id) {
  const q = QR_DATA.find(x => x.id === id);
  const img = await getQRImage(id);
  document.querySelectorAll('#qrDisplay').forEach(el => {
    el.innerHTML = img
      ? `<img class="qr-img" src="${esc(img)}" alt="${q.label} QR code" onerror="this.outerHTML='<div class=qr-placeholder>QR not available</div>'">`
      : `<div class="qr-placeholder"><div style="font-size:34px">📷</div><div style="font-weight:700;color:${q.color}">${q.label} QR</div><div style="font-size:11px;margin-top:2px">Not uploaded yet</div></div>`;
  });
}
function switchQR(id) {
  activeQR = id;
  document.querySelectorAll('.qr-tab').forEach((t, i) => t.classList.toggle('active', QR_DATA[i % QR_DATA.length].id === id));
  loadQR(id);
}
function closeOrder() {
  $id('orderModal').classList.remove('show');
  if (!document.querySelector('.modal-overlay.show, .drawer.show')) $id('overlay').classList.remove('show');
}

/* ── place order ── */
function fieldErr(id, inputId, msg) {
  const e = $id(id), i = $id(inputId);
  if (e) { e.textContent = msg || ''; e.classList.toggle('show', !!msg); }
  if (i) i.classList.toggle('invalid', !!msg);
  return !msg;
}
function formError(msg) { const e = $id('coErr'); if (!e) return; e.textContent = msg || ''; e.style.display = msg ? 'block' : 'none'; }

async function insertOrder(order, extras) {
  try { return await DB.addOrder({ ...order, ...extras }); }
  catch (e) {
    const m = String(e.message || e);
    if (/duplicate key|23505/.test(m)) return 'dup';                       // already saved by an earlier attempt
    if (/column|PGRST204|schema cache|42703/i.test(m)) return await DB.addOrder(order);  // optional columns not created yet
    throw e;
  }
}

async function placeOrder() {
  const name = $id('oName').value.trim();
  const phone = normPhone($id('oPhone').value);
  const email = $id('oEmail').value.trim().toLowerCase();
  const address = $id('oAddress').value.trim();
  const pin = $id('oPin').value.trim();
  const note = $id('oNote').value.trim();
  const utr = ($id('oUTR')?.value || '').trim();
  const t = totals();
  formError('');

  const checks = [
    fieldErr('eName', 'oName', name.length < 2 ? 'Please enter your name.' : ''),
    fieldErr('ePhone', 'oPhone', !validPhone(phone) ? 'Enter a valid 10-digit mobile number.' : ''),
    fieldErr('eEmail', 'oEmail', email && !validEmail(email) ? 'That email doesn’t look right.' : ''),
    fieldErr('eAddress', 'oAddress', address.length < 10 ? 'Please enter your full delivery address.' : ''),
    fieldErr('ePin', 'oPin', !/^\d{6}$/.test(pin) ? 'Enter the 6-digit PIN code.' : ''),
    fieldErr('eUtr', 'oUTR', utr && !/^[A-Za-z0-9]{8,24}$/.test(utr) ? 'A UTR has 8–24 letters/numbers. Leave blank if unsure.' : ''),
  ];
  if (checks.includes(false)) {
    formError('Please fix the highlighted fields.');
    document.querySelector('#orderModalBox .invalid')?.focus();
    return;
  }

  const btn = $id('placeBtn'); btn.textContent = 'Placing your order…'; btn.disabled = true;
  const s = getSession();
  const paid = t.total > 0 && utr && (payMethod === 'upi' || payMethod === 'bank');
  const methodLabel = t.total <= 0 ? 'No payment needed' : payMethod === 'upi' ? 'UPI' : payMethod === 'bank' ? 'Bank transfer' : 'Pay on delivery';
  const now = new Date().toLocaleString('en-IN');
  const logs = [{ time: now, action: `Order placed | Payment: ${methodLabel}${paid ? ' | UTR: ' + utr : ''}${appliedCoupon ? ` | Coupon ${appliedCoupon.code}${t.discount ? ' (−₹' + t.discount + ')' : ' (free delivery)'}` : ''}` }];
  const order = {
    id: pendingOrderId, date: now,
    customer_name: name, phone, email: email || '',
    address: `${address}, PIN ${pin}`, note,
    status: 'Pending',
    payment_status: paid ? 'Paid (Pending Verification)' : 'Pending',
    utr: paid ? utr : '',
    customer_email: ((s ? s.email : '') || email || '').toLowerCase(),
    items: currentOrder.items,
    total: t.total,
    order_logs: logs,
  };
  const extras = { payment_method: methodLabel, coupon_code: appliedCoupon ? appliedCoupon.code : null, discount: t.discount || 0 };

  try {
    await insertOrder(order, extras);
    if (appliedCoupon) { DB.getCoupon(appliedCoupon.code).then(c => c && DB.useCoupon(c.code, (c.used_count || 0) + 1)).catch(() => {}); }
    if (currentOrder.isCart) { saveCart([]); updateCartBadge(); }
    try { localStorage.setItem('ra_last_addr', JSON.stringify({ address, pin })); } catch {}
    trackEvent('order', order.id);
    showOrderSuccess(order, methodLabel, t);
  } catch (e) {
    console.error('Order error:', e);
    btn.disabled = false; btn.textContent = `Place order · ${fmtINR(t.total)}`;
    formError('Could not place the order — please check your internet and try again. Still stuck? Send your order on WhatsApp instead:');
    const fb = document.createElement('a');
    fb.className = 'btn-wa'; fb.style.marginBottom = '12px'; fb.target = '_blank'; fb.rel = 'noopener';
    fb.href = `https://wa.me/${SELLER_WA}?text=` + encodeURIComponent(orderMessage(order, methodLabel));
    fb.textContent = '💬 Send order on WhatsApp';
    $id('coErr').after(fb);
  }
}

function orderMessage(o, methodLabel) {
  return `Hi Priya! I placed an order on your website.\nOrder ID: ${o.id}\n` +
    o.items.map(i => `• ${i.name}${i.variant ? ' (' + i.variant + ')' : ''} × ${i.qty} — ₹${i.price * i.qty}`).join('\n') +
    `\nTotal: ₹${o.total}\nPayment: ${methodLabel}${o.utr ? ' (UTR ' + o.utr + ')' : ''}\nName: ${o.customer_name}\nPhone: ${o.phone}\nAddress: ${o.address}` +
    (o.note ? `\nCustom details: ${o.note}` : '');
}

function showOrderSuccess(order, methodLabel, t) {
  const s = getSession();
  const waLink = `https://wa.me/${SELLER_WA}?text=` + encodeURIComponent(orderMessage(order, methodLabel));
  $id('orderModalBox').innerHTML = `
    <div class="order-success">
      <div class="success-icon">🎉</div>
      <h3>Order placed!</h3>
      <p>Thank you, <strong>${esc(order.customer_name)}</strong>! Your order is with Priya now.</p>
      <div class="order-id-chip">${esc(order.id)}<button onclick="copyText('${esc(order.id)}').then(()=>showToast('Order ID copied ✓','info'))">Copy</button></div>
      <p>${order.utr ? `Payment noted (UTR <strong>${esc(order.utr)}</strong>) — we’ll verify it shortly.`
        : payMethod === 'upi' && t.total > 0 ? `If you’ve paid, send the UTR on WhatsApp so we can confirm faster.`
        : `We’ll contact you on <strong>${esc(order.phone)}</strong> within 24 hours to confirm.`} 💛</p>
      <div class="success-actions">
        <a class="btn-wa" href="${esc(waLink)}" target="_blank" rel="noopener" onclick="trackEvent('click','order-whatsapp')">💬 Send order details on WhatsApp</a>
        ${s ? '<button class="btn-secondary" onclick="closeOrder();openTracking()">📦 Track my order</button>' : '<button class="btn-secondary" onclick="closeOrder();openAuth(\'register\')">Create an account to track orders</button>'}
        <button class="btn-cancel" onclick="closeOrder()">Continue shopping</button>
      </div>
    </div>`;
  $id('orderModalBox').scrollTop = 0;
}

/* ══════════════════════════════
   MY ORDERS
══════════════════════════════ */
async function openTracking() {
  const s = getSession(); if (!s) { openAuth(); return; }
  closeProfile();
  const box = $id('trackModalBox');
  box.innerHTML = `<div class="modal-head"><h2>📦 My orders</h2><button class="btn-close" onclick="closeTracking()" aria-label="Close">×</button></div>
    <div style="text-align:center;padding:30px;color:var(--muted)">⏳ Loading your orders…</div>`;
  $id('trackModal').classList.add('show'); $id('overlay').classList.add('show');
  try {
    const orders = await DB.getMyOrders(s.email);
    myOrdersCache = orders;
    const head = `<div class="modal-head"><h2>📦 My orders</h2><div style="display:flex;gap:8px;align-items:center"><button class="btn-secondary" style="padding:7px 14px;font-size:12px" onclick="openProfileModal()">⚙️ Account</button><button class="btn-close" onclick="closeTracking()" aria-label="Close">×</button></div></div>`;
    box.innerHTML = orders.length ? head + orders.map(buildOrderCard).join('') : head + `
      <div style="text-align:center;padding:36px 10px;color:var(--muted)"><div style="font-size:44px;margin-bottom:10px">📭</div><p>No orders yet</p>
      <button class="btn-place-order" onclick="closeTracking()" style="width:auto;padding:11px 26px;margin-top:16px">Start shopping</button></div>`;
  } catch (e) {
    box.innerHTML = `<div class="modal-head"><h2>📦 My orders</h2><button class="btn-close" onclick="closeTracking()">×</button></div><div style="text-align:center;padding:36px;color:var(--muted)"><p>Could not load orders. Please try again.</p></div>`;
  }
}

function buildOrderCard(o) {
  const cancelled = o.status === 'Cancelled';
  const curIdx = STEPS.indexOf(o.status);
  const pct = cancelled ? 0 : Math.max(0, curIdx / (STEPS.length - 1)) * 75;   // bar spans the 75% between first and last dot
  const logs = o.order_logs || [];
  const stepsHtml = STEPS.map((st, i) => {
    let dc = '', lc = '';
    if (!cancelled && i < curIdx) { dc = 'done'; lc = 'done'; }
    if (!cancelled && i === curIdx) { dc = 'current'; lc = 'current'; }
    return `<div class="status-step"><div class="step-dot ${dc}">${(!cancelled && i <= curIdx) ? STEP_ICONS[st] : '○'}</div><div class="step-label ${lc}">${st}</div></div>`;
  }).join('');
  const pay = o.payment_status || 'Payment pending';
  const payColor = pay.includes('Verified') ? '#2d7a4f' : pay.includes('Verification') ? '#d9730d' : '#7a5f4f';
  return `<div class="order-track-card">
    <div class="order-track-header">
      <div><div class="order-track-id">${esc(o.id)}</div><div style="font-size:11.5px;color:var(--muted)">${esc(o.date || '')}</div>
        <div style="font-size:12px;font-weight:600;color:${payColor}">${esc(pay)}${o.payment_method ? ' · ' + esc(o.payment_method) : ''}</div></div>
      <div class="order-track-total">${fmtINR(o.total)}</div>
    </div>
    <div class="order-track-items">${(o.items || []).map(i => `${esc(i.name)}${i.variant ? ' (' + esc(i.variant) + ')' : ''} ×${i.qty}`).join(' • ')}</div>
    ${cancelled ? '<div class="cancelled-bar">❌ Order cancelled</div>'
      : `<div class="status-bar-wrap"><div class="status-bar-bg"></div><div class="status-bar-fill" style="width:${pct}%"></div><div class="status-steps">${stepsHtml}</div></div>`}
    ${logs.length ? `<div class="order-log-section"><div class="order-log-title">📋 Activity</div>
      ${logs.map(l => `<div class="log-entry"><div class="log-dot"></div><div><span class="log-action">${esc(l.action)}</span> <span>• ${esc(l.time)}</span></div></div>`).join('')}</div>` : ''}
    <button class="reorder-btn" onclick="reorder('${jsq(o.id)}')">🔁 Order again</button>
  </div>`;
}
function reorder(idEnc) {
  const o = myOrdersCache.find(x => x.id === unjsq(idEnc)); if (!o) return;
  let added = 0;
  (o.items || []).forEach(i => {
    const p = allProducts.find(x => x.name === i.name); if (!p) return;
    const v = i.variant ? (p.variants || []).find(x => x.label === i.variant) : ((p.variants || []).length === 1 ? p.variants[0] : null);
    if (i.variant && !v) return;
    for (let k = 0; k < i.qty; k++) addToCart(p.id, v);
    added++;
  });
  closeTracking();
  if (added) openCart(); else showToast('Those items are no longer available', 'info');
}
function closeTracking() {
  $id('trackModal').classList.remove('show');
  if (!document.querySelector('.modal-overlay.show, .drawer.show')) $id('overlay').classList.remove('show');
}

/* ══════════════════════════════
   MY ACCOUNT
══════════════════════════════ */
function openProfileModal() {
  const s = getSession(); if (!s) { openAuth(); return; }
  closeTracking();
  const initial = esc((s.name || '?')[0].toUpperCase());
  $id('profileModalBox').innerHTML = `
    <div class="modal-head"><h2>⚙️ My account</h2><button class="btn-close" onclick="closeProfile()" aria-label="Close">×</button></div>
    <div style="background:var(--cream);border:1px solid var(--line);border-radius:16px;padding:14px;margin-bottom:16px;display:flex;align-items:center;gap:14px">
      <div style="position:relative;flex-shrink:0">
        ${s.avatar ? `<img src="${esc(s.avatar)}" id="profileAvatar" alt="" style="width:58px;height:58px;border-radius:50%;object-fit:cover;border:2px solid var(--amber-pale)">`
          : `<div id="profileAvatarPh" style="width:58px;height:58px;border-radius:50%;background:var(--amber-pale);color:var(--amber);font:700 24px var(--font-head);display:flex;align-items:center;justify-content:center">${initial}</div>`}
        <label for="avatarUpload" style="position:absolute;bottom:-2px;right:-2px;width:24px;height:24px;border-radius:50%;background:var(--amber);color:#fff;display:flex;align-items:center;justify-content:center;cursor:pointer;font-size:12px;border:2px solid #fff" aria-label="Change photo">✎</label>
        <input type="file" id="avatarUpload" accept="image/*" style="display:none" onchange="uploadProfileAvatar(event)">
      </div>
      <div style="min-width:0"><div style="font-weight:700;font-size:16px">${esc(s.name)}</div>
        <div style="font-size:12.5px;color:var(--muted);overflow-wrap:anywhere">${esc(s.email)}</div>
        <div style="font-size:12.5px;color:var(--muted)">${esc(s.phone || '')}</div></div>
    </div>
    <div class="auth-tabs" style="overflow-x:auto">${['Orders', 'Reviews', 'Password', 'Theme', 'Account'].map((t, i) =>
      `<button class="auth-tab${i === 0 ? ' active' : ''}" style="font-size:12.5px;padding:9px 6px" id="ptab-${t.toLowerCase()}" onclick="switchProfileTab('${t.toLowerCase()}')">${t}</button>`).join('')}</div>
    <div id="profileContent"></div>`;
  $id('profileModal').classList.add('show'); $id('overlay').classList.add('show');
  switchProfileTab('orders');
}

async function switchProfileTab(tab) {
  document.querySelectorAll('[id^="ptab-"]').forEach(b => b.classList.toggle('active', b.id === 'ptab-' + tab));
  const s = getSession(); if (!s) return;
  const c = $id('profileContent');
  const load = '<div style="text-align:center;padding:22px;color:var(--muted)">⏳ Loading…</div>';
  if (tab === 'orders') {
    c.innerHTML = load;
    try { myOrdersCache = await DB.getMyOrders(s.email); c.innerHTML = myOrdersCache.length ? myOrdersCache.map(buildOrderCard).join('') : '<div style="text-align:center;padding:22px;color:var(--muted)">📭 No orders yet.</div>'; }
    catch { c.innerHTML = '<div style="text-align:center;padding:22px;color:var(--muted)">Could not load orders.</div>'; }
  } else if (tab === 'reviews') {
    c.innerHTML = load;
    try {
      const rv = await DB.getMyReviews(s.email);
      c.innerHTML = rv.length ? rv.map(r => `
        <div style="background:var(--cream);border-radius:14px;padding:14px;margin-bottom:10px;border:1px solid var(--line)">
          <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:6px;gap:8px;flex-wrap:wrap">
            <div><span style="color:#e9a50c">${'★'.repeat(r.rating || 5)}</span>${r.product_name ? `<span style="font-size:12px;color:var(--amber);font-weight:600;margin-left:6px">— ${esc(r.product_name)}</span>` : ''}</div>
            <div style="display:flex;align-items:center;gap:8px">
              <span style="font-size:11px;padding:2px 9px;border-radius:10px;font-weight:600;background:${r.approved ? '#e8f8f0' : '#fef3e2'};color:${r.approved ? '#2d7a4f' : '#d9730d'}">${r.approved ? 'Published' : 'Awaiting approval'}</span>
              <button onclick="deleteMyReview(${+r.id})" aria-label="Delete review" style="background:none;border:none;font-size:16px">🗑</button></div>
          </div>
          ${r.comment ? `<div style="font-size:13.5px;overflow-wrap:anywhere">“${esc(r.comment)}”</div>` : ''}
          ${r.photo ? `<img src="${esc(r.photo)}" alt="" style="width:80px;height:80px;border-radius:10px;object-fit:cover;margin-top:8px" onerror="this.style.display='none'">` : ''}
        </div>`).join('')
        : `<div style="text-align:center;padding:22px;color:var(--muted)"><div style="font-size:36px">⭐</div><p>You haven't written a review yet.</p><button class="btn-place-order" style="width:auto;padding:10px 22px;margin-top:12px" onclick="closeProfile();openReviewModal()">Write a review</button></div>`;
    } catch { c.innerHTML = '<div style="text-align:center;padding:22px;color:var(--muted)">Could not load reviews.</div>'; }
  } else if (tab === 'password') {
    c.innerHTML = `
      <div class="form-group"><label for="pCurrPass">Current password</label><input type="password" id="pCurrPass" autocomplete="current-password"></div>
      <div class="form-group"><label for="pNewPass">New password</label><input type="password" id="pNewPass" placeholder="At least 6 characters" autocomplete="new-password"></div>
      <div class="form-group"><label for="pConfPass">Confirm new password</label><input type="password" id="pConfPass" autocomplete="new-password"></div>
      <div class="form-error" id="pwErr" role="alert"></div>
      <button class="btn-place-order" id="pwBtn" onclick="changeMyPassword()">Update password</button>`;
  } else if (tab === 'theme') {
    const cur = getTheme();
    c.innerHTML = `<p style="font-size:13px;color:var(--muted);margin-bottom:12px">Choose a colour theme for your device:</p>
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px">${[
        { id: 'default', name: 'Classic amber', color: '#b9622b' }, { id: 'rose', name: 'Rose pink', color: '#b0174f' },
        { id: 'teal', name: 'Ocean teal', color: '#00796b' }, { id: 'purple', name: 'Royal purple', color: '#7b1fa2' },
      ].map(t => `<button onclick="applyThemeAndSave('${t.id}')" style="padding:14px;border-radius:14px;border:2.5px solid ${cur === t.id ? t.color : 'var(--line)'};background:${cur === t.id ? t.color + '18' : '#fff'};font-weight:600;font-size:13px;display:flex;align-items:center;gap:8px"><span style="width:20px;height:20px;border-radius:50%;background:${t.color};flex-shrink:0"></span>${t.name}${cur === t.id ? ' ✓' : ''}</button>`).join('')}</div>`;
  } else if (tab === 'account') {
    c.innerHTML = `
      <button onclick="doLogout()" class="btn-cancel" style="width:100%;margin-bottom:14px">🚪 Logout</button>
      <div style="background:#fdecea;border-radius:14px;padding:16px">
        <div style="font-weight:700;color:var(--danger);margin-bottom:6px">⚠️ Delete account</div>
        <p style="font-size:13px;color:#8c4040;line-height:1.6;margin-bottom:12px">This permanently deletes your account. Your past orders stay with the shop. This can’t be undone.</p>
        <div class="form-group" style="margin-bottom:10px"><input type="password" id="delPass" placeholder="Enter your password to confirm" autocomplete="current-password"></div>
        <div class="form-error" id="delErr"></div>
        <button onclick="deleteMyAccount()" style="background:var(--danger);color:#fff;border:none;border-radius:10px;padding:10px 18px;font-size:13px;font-weight:600">Delete my account</button>
      </div>`;
  }
}
function applyThemeAndSave(id) { applyTheme(id); switchProfileTab('theme'); showToast('Theme updated ✓'); }

async function changeMyPassword() {
  const s = getSession(); if (!s) return;
  const curr = $id('pCurrPass').value, nw = $id('pNewPass').value, conf = $id('pConfPass').value;
  const err = (m) => { const e = $id('pwErr'); e.textContent = m; e.style.display = m ? 'block' : 'none'; };
  err('');
  if (!curr || !nw || !conf) return err('Please fill in all three fields.');
  if (nw.length < 6) return err('New password must be at least 6 characters.');
  if (nw !== conf) return err('The new passwords don’t match.');
  $id('pwBtn').disabled = true;
  try {
    const user = await DB.findUser(s.email);
    if (!user) { $id('pwBtn').disabled = false; return err('Account not found. Please login again.'); }
    const chk = await checkPassword(user, curr);
    if (!chk.ok) { $id('pwBtn').disabled = false; return err(chk.insecure ? 'Open the site with https:// to change your password.' : 'Your current password is incorrect.'); }
    await DB.updateUser(s.email, { password: (await hashPassword(nw, user.email)) || nw });
    ['pCurrPass', 'pNewPass', 'pConfPass'].forEach(i => $id(i).value = '');
    showToast('Password updated ✓');
  } catch (e) { console.error(e); err('Could not update the password. Please try again.'); }
  $id('pwBtn') && ($id('pwBtn').disabled = false);
}

async function deleteMyReview(id) {
  if (!confirm('Delete this review?')) return;
  try { await DB.deleteReview(id); showToast('Review deleted'); switchProfileTab('reviews'); loadAndRenderReviews(); }
  catch { showToast('Could not delete the review', 'error'); }
}

async function deleteMyAccount() {
  const s = getSession(); if (!s) return;
  const pass = $id('delPass').value; const err = $id('delErr');
  err.style.display = 'none';
  if (!pass) { err.textContent = 'Enter your password to confirm.'; err.style.display = 'block'; return; }
  try {
    const user = await DB.findUser(s.email);
    const chk = user ? await checkPassword(user, pass) : { ok: false };
    if (!chk.ok) { err.textContent = 'Incorrect password.'; err.style.display = 'block'; return; }
    await DB.deleteUser(s.email);
    saveSession(null); closeAll(); updateUserBtn(); applyUnread(0);
    showToast('Account deleted. Goodbye! 👋', 'info');
    window.dispatchEvent(new CustomEvent('auth:change'));
  } catch { showToast('Could not delete the account', 'error'); }
}

async function uploadProfileAvatar(event) {
  const file = event.target.files[0]; if (!file) return;
  const s = getSession(); if (!s) return;
  try {
    const b64 = await compressImage(file, { max: 256, quality: 0.8 });
    await DB.updateUser(s.email, { avatar: b64 });
    s.avatar = b64; saveSession(s);
    const img = $id('profileAvatar');
    if (img) img.src = b64; else { const ph = $id('profileAvatarPh'); if (ph) ph.outerHTML = `<img src="${b64}" id="profileAvatar" alt="" style="width:58px;height:58px;border-radius:50%;object-fit:cover;border:2px solid var(--amber-pale)">`; }
    showToast('Profile photo updated ✓');
  } catch (e) { console.error(e); showToast('Could not update the photo', 'error'); }
}
function closeProfile() {
  $id('profileModal').classList.remove('show');
  if (!document.querySelector('.modal-overlay.show, .drawer.show')) $id('overlay').classList.remove('show');
}

/* ══════════════════════════════
   ANNOUNCEMENT
══════════════════════════════ */
function renderAnnouncement() {
  const msg = (STORE.store_announcement || '').trim();
  const bar = $id('announceBar'); if (!bar) return;
  let dismissed = ''; try { dismissed = sessionStorage.getItem('ra_ann_x'); } catch {}
  if (!msg || dismissed === msg) { bar.hidden = true; return; }
  bar.hidden = false;
  bar.innerHTML = `<span>${esc(msg)}</span><button aria-label="Dismiss">✕</button>`;
  bar.querySelector('button').onclick = () => { bar.hidden = true; try { sessionStorage.setItem('ra_ann_x', msg); } catch {} };
}

/* ══════════════════════════════
   INIT
══════════════════════════════ */
function updateProductCount() { const el = $id('productCount'); if (el && allProducts.length) el.textContent = allProducts.length + '+'; }

function applyProducts(list) {
  allProducts = list;
  buildCatBar(); renderProducts(); updateProductCount(); updateProductSchema();
  syncCart();
}

async function loadProducts() {
  let shown = false;
  try {
    const raw = localStorage.getItem('resign_prod_cache');
    if (raw) { const { data } = JSON.parse(raw); if (data && data.length) { applyProducts(data); shown = true; } }
  } catch {}
  try {
    let fresh = await sb('products?order=id.asc');
    if (!fresh.length && !shown) {
      $id('productsGrid').innerHTML = '<div class="no-products"><div style="font-size:40px">⏳</div><p>Setting up the shop…</p></div>';
      if (await maybeSeedProducts()) fresh = await sb('products?order=id.asc');
    }
    try { localStorage.setItem('resign_prod_cache', JSON.stringify({ data: fresh, ts: Date.now() })); } catch {}
    if (!shown || productSig(fresh) !== productSig(allProducts)) applyProducts(fresh);
  } catch (e) {
    console.error('Products fetch error:', e);
    if (!allProducts.length) $id('productsGrid').innerHTML = '<div class="no-products"><div style="font-size:40px">⚠️</div><p>Could not load products.<br>Please check your internet connection.</p><button onclick="location.reload()">Try again</button></div>';
  }
}

function handleDeepLinks() {
  const q = new URLSearchParams(location.search);
  const p = +q.get('p');
  if (p) { if (allProducts.find(x => x.id === p)) openDetail(p); else showToast('That product is no longer available', 'info'); }
  const open = q.get('open');
  if (open === 'cart') openCart();
  else if (open === 'orders') openTracking();
  else if (open === 'account') openProfileModal();
  // a reward from the games page: remember it and fill it in at checkout
  const cp = String(q.get('coupon') || '').trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '').slice(0, 24);
  if (cp) { try { sessionStorage.setItem('ra_coupon', cp); } catch {} showToast(`Coupon ${cp} saved — it’ll be applied at checkout 🏷️`, 'info'); }
  if (open || cp) { try { history.replaceState(null, '', location.pathname + location.hash); } catch {} }
}

async function init() {
  initTheme();
  wireCatalogueEvents();
  $id('yr') && ($id('yr').textContent = new Date().getFullYear());
  getStoreSettings().then(s => { STORE = { ...s, _loaded: true }; renderAnnouncement(); });
  await loadProducts();
  loadAndRenderReviews();
  handleDeepLinks();
}
if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
