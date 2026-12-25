// ═══════════════════════════════════════════
// SUPABASE CONFIG — edit only this file
// ═══════════════════════════════════════════
const SB_URL = 'https://qylcnaygpamgzdaokdku.supabase.co';
const SB_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InF5bGNuYXlncGFtZ3pkYW9rZGt1Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3Nzc3NTQyNjgsImV4cCI6MjA5MzMzMDI2OH0._JDbEt1gcUpV4TgZpUJrPuEw0EGnF-j6chmCMyOxlGE';

async function sb(path, opt = {}) {
  const { prefer, headers, ...rest } = opt;
  const res = await fetch(SB_URL + '/rest/v1/' + path, {
    ...rest,
    headers: {
      'apikey': SB_KEY,
      'Authorization': 'Bearer ' + SB_KEY,
      'Content-Type': 'application/json',
      'Prefer': prefer || 'return=representation',
      ...(headers || {})
    }
  });
  if (!res.ok) { const e = await res.text(); throw new Error(e); }
  const t = await res.text();
  return t ? JSON.parse(t) : [];
}

// Read every row of a (possibly large) query — PostgREST caps one response at ~1000 rows
async function sbAll(path, pageSize = 1000, maxPages = 30) {
  let out = [];
  for (let i = 0; i < maxPages; i++) {
    const rows = await sb(path, { headers: { 'Range-Unit': 'items', 'Range': `${i * pageSize}-${(i + 1) * pageSize - 1}` } });
    out = out.concat(rows);
    if (rows.length < pageSize) break;
  }
  return out;
}

// Exact-match PostgREST filter value (handles commas, dots, quotes, etc.)
const pgq = (v) => encodeURIComponent(String(v));
// Case-insensitive exact match for ilike (escapes the % and _ wildcards that are legal in e-mail addresses)
const ilq = (v) => pgq(String(v).trim().replace(/[\\%_]/g, m => '\\' + m));

const DB = {
  // Products — with localStorage cache (10 min TTL)
  getProducts: async () => {
    try {
      const raw = localStorage.getItem('resign_prod_cache');
      if (raw) {
        const { data, ts } = JSON.parse(raw);
        if (Date.now() - ts < 10 * 60 * 1000 && data && data.length) return data;
      }
    } catch {}
    const data = await sb('products?order=id.asc');
    try { if (data && data.length) localStorage.setItem('resign_prod_cache', JSON.stringify({ data, ts: Date.now() })); } catch {}
    return data;
  },
  addProduct:    (p)     => { localStorage.removeItem('resign_prod_cache'); return sb('products', { method:'POST', body:JSON.stringify(p) }); },
  updateProduct: (id, p) => { localStorage.removeItem('resign_prod_cache'); return sb('products?id=eq.'+id, { method:'PATCH', body:JSON.stringify(p) }); },
  deleteProduct: (id)    => { localStorage.removeItem('resign_prod_cache'); return sb('products?id=eq.'+id, { method:'DELETE', prefer:'return=minimal' }); },

  // Orders
  getOrders:      ()         => sb('orders?order=created_at.desc'),
  getMyOrders:    (email)    => sb('orders?customer_email=ilike.'+ilq(email)+'&order=created_at.desc'),
  addOrder:       (o)        => sb('orders', { method:'POST', body:JSON.stringify(o) }),
  updateOrder:    (id, o)    => sb('orders?id=eq.'+pgq(id), { method:'PATCH', body:JSON.stringify(o) }),
  deleteOrder:    (id)       => sb('orders?id=eq.'+pgq(id), { method:'DELETE', prefer:'return=minimal' }),
  deleteAllOrders:()         => sb('orders?created_at=gte.2000-01-01', { method:'DELETE', prefer:'return=minimal' }),

  // Users — emails are matched case-insensitively so "Ayan@x.com" and "ayan@x.com" are the same person
  findUser:       (email)    => sb('users?email=ilike.'+ilq(email)).then(r => r.find(u => (u.email||'').toLowerCase() === String(email).trim().toLowerCase()) || null),
  addUser:        (u)        => sb('users', { method:'POST', body:JSON.stringify(u) }),
  updateUser:     (email, u) => sb('users?email=eq.'+pgq(email), { method:'PATCH', body:JSON.stringify(u) }),
  deleteUser:     (email)    => sb('users?email=eq.'+pgq(email), { method:'DELETE', prefer:'return=minimal' }),
  // Public-safe lookups (never pulls passwords)
  getAvatars: (emails) => emails.length
    ? sb('users?select=email,avatar&email=in.(' + emails.map(e => '"' + String(e).replace(/"/g,'') + '"').map(encodeURIComponent).join(',') + ')')
    : Promise.resolve([]),

  // Reviews (list queries skip nothing but are limited — photos are small after compression)
  getApprovedReviews: ()     => sb('reviews?approved=eq.true&order=created_at.desc&limit=60'),
  getMyReviews:   (email)    => sb('reviews?customer_email=ilike.'+ilq(email)+'&order=created_at.desc'),
  addReview:      (r)        => sb('reviews', { method:'POST', body:JSON.stringify(r) }),
  deleteReview:   (id)       => sb('reviews?id=eq.'+id, { method:'DELETE', prefer:'return=minimal' }),

  // Admin
  getAdminCreds:  ()         => sb('admin_settings?key=in.(admin_id,admin_password)'),
  updateAdminPass:(val)      => sb('admin_settings?key=eq.admin_password', { method:'PATCH', body:JSON.stringify({value:val}) }),

  // QR codes — stored in admin_settings as base64
  getQR:    (name)   => sb('admin_settings?key=eq.qr_'+name).then(r => r[0]?.value||null),
  setQR:    (name,v) => DB.setSetting('qr_'+name, v),

  // Generic key/value settings (admin_settings table)
  getSettings: (keys) => sb('admin_settings?key=in.(' + keys.join(',') + ')').then(rows => { const o = {}; rows.forEach(r => o[r.key] = r.value); return o; }),
  setSetting: (key, value) => sb('admin_settings?key=eq.'+pgq(key)).then(r =>
    r[0] ? sb('admin_settings?key=eq.'+pgq(key), {method:'PATCH', body:JSON.stringify({value})})
         : sb('admin_settings', {method:'POST', body:JSON.stringify({key, value})})
  ),

  // Coupons
  getCoupon: (code) => sb('coupons?code=eq.'+pgq(String(code).trim().toUpperCase())).then(r => r[0]||null),
  getActiveCoupons: () => sb('coupons?active=eq.true&select=code,kind,amount,min_order,max_discount,expires_at,max_uses,used_count,label'),
  useCoupon: (code, used) => sb('coupons?code=eq.'+pgq(code), { method:'PATCH', body:JSON.stringify({used_count: used}), prefer:'return=minimal' }),

  // Analytics (anonymous, best-effort)
  track: (ev) => sb('site_events', { method:'POST', body:JSON.stringify(ev), prefer:'return=minimal' }),
};

// Local helpers
const SS_KEY    = 'resign_session';
const CART_KEY  = 'resign_cart';
const THEME_KEY = 'resign_theme';
const ADMIN_SS  = 'resign_admin_session';
const getSession    = () => { try { return JSON.parse(localStorage.getItem(SS_KEY)) || null; } catch { return null; } };
const saveSession   = (d) => { try { d ? localStorage.setItem(SS_KEY, JSON.stringify(d)) : localStorage.removeItem(SS_KEY); } catch {} };
const getCart       = () => { try { return JSON.parse(localStorage.getItem(CART_KEY)) || []; } catch { return []; } };
const saveCart      = (d) => { try { localStorage.setItem(CART_KEY, JSON.stringify(d)); } catch {} };
const getTheme      = () => { try { return localStorage.getItem(THEME_KEY) || 'default'; } catch { return 'default'; } };
const saveTheme     = (t) => { try { localStorage.setItem(THEME_KEY, t); } catch {} };
const getAdminSess  = () => { try { return localStorage.getItem(ADMIN_SS) === 'true'; } catch { return false; } };
const saveAdminSess = (v) => { try { v ? localStorage.setItem(ADMIN_SS,'true') : localStorage.removeItem(ADMIN_SS); } catch {} };
