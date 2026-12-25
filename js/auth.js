// ═══════════════════════════════════════════
// AUTH.JS — Login, Register, Logout (shared by every page)
// ═══════════════════════════════════════════
'use strict';

/* ── password hashing (PBKDF2). Old plain-text accounts keep working and are upgraded on next login ── */
async function hashPassword(pass, email) {
  if (!(window.crypto && crypto.subtle)) return null;
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey('raw', enc.encode(pass), 'PBKDF2', false, ['deriveBits']);
  const salt = enc.encode('resin-aura:' + String(email).trim().toLowerCase());
  const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', salt, iterations: 100000, hash: 'SHA-256' }, key, 256);
  return 'pbkdf2$100000$' + [...new Uint8Array(bits)].map(b => b.toString(16).padStart(2, '0')).join('');
}
// → { ok, upgrade, insecure }
async function checkPassword(user, pass) {
  const stored = user.password || '';
  if (stored.startsWith('pbkdf2$')) {
    const h = await hashPassword(pass, user.email);
    if (h === null) return { ok: false, insecure: true };
    return { ok: h === stored };
  }
  return { ok: stored === pass, upgrade: stored === pass };
}

/* shrink an existing (possibly huge) avatar data-URI */
function shrinkDataUrl(src, max = 160, q = 0.78) {
  return new Promise(resolve => {
    const img = new Image();
    img.onload = () => {
      const k = Math.min(1, max / Math.max(img.width, img.height));
      const c = document.createElement('canvas'); c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
      const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.drawImage(img, 0, 0, c.width, c.height);
      resolve(c.toDataURL('image/jpeg', q));
    };
    img.onerror = () => resolve(src);
    img.src = src;
  });
}

/* ── modal open / close ── */
function openAuth(tab = 'login') {
  closeMobileMenu && closeMobileMenu();
  switchTab(tab);
  $id('authModal').classList.add('show');
  $id('overlay')?.classList.add('show');
  setTimeout(() => $id(tab === 'login' ? 'lE' : 'rN')?.focus(), 120);
}
function closeAuth() {
  $id('authModal')?.classList.remove('show');
  if (!document.querySelector('.modal-overlay.show, .drawer.show')) $id('overlay')?.classList.remove('show');
}
function authError(msg) {
  const el = $id('authErr'); if (!el) return;
  el.textContent = msg || ''; el.style.display = msg ? 'block' : 'none';
}
function togglePw(id, btn) {
  const i = $id(id); if (!i) return;
  const show = i.type === 'password'; i.type = show ? 'text' : 'password';
  btn.textContent = show ? '🙈' : '👁'; btn.setAttribute('aria-label', show ? 'Hide password' : 'Show password');
}

function switchTab(tab) {
  $id('tabLogin').classList.toggle('active', tab === 'login');
  $id('tabRegister').classList.toggle('active', tab === 'register');
  const pw = (id, ph, ac) => `<div class="pw-wrap"><input type="password" id="${id}" placeholder="${ph}" autocomplete="${ac}"><button type="button" class="pw-toggle" onclick="togglePw('${id}',this)" aria-label="Show password">👁</button></div>`;
  $id('authContent').innerHTML = tab === 'login' ? `
    <div class="form-group"><label for="lE">Email</label><input type="email" id="lE" placeholder="your@email.com" autocomplete="email" inputmode="email"></div>
    <div class="form-group"><label for="lP">Password</label>${pw('lP', 'Your password', 'current-password')}</div>
    <div class="form-error" id="authErr" role="alert"></div>
    <button class="btn-primary-block" id="authBtn" onclick="doLogin()">Login</button>
    <p class="auth-switch">New here? <button onclick="switchTab('register')">Create an account</button></p>` : `
    <div class="form-group"><label for="rN">Full name</label><input type="text" id="rN" placeholder="Your name" autocomplete="name"></div>
    <div class="form-group"><label for="rE">Email</label><input type="email" id="rE" placeholder="your@email.com" autocomplete="email" inputmode="email"></div>
    <div class="form-group"><label for="rPh">Mobile number</label><input type="tel" id="rPh" placeholder="10-digit mobile number" autocomplete="tel" inputmode="numeric"></div>
    <div class="form-group"><label for="rP">Password</label>${pw('rP', 'At least 6 characters', 'new-password')}</div>
    <div class="form-error" id="authErr" role="alert"></div>
    <button class="btn-primary-block" id="authBtn" onclick="doRegister()">Create account</button>
    <p class="auth-switch">Already registered? <button onclick="switchTab('login')">Login</button></p>`;
  $id('authContent').querySelectorAll('input').forEach(i => i.addEventListener('keydown', e => {
    if (e.key === 'Enter') (tab === 'login' ? doLogin() : doRegister());
  }));
}

function authBusy(on, label) { const b = $id('authBtn'); if (!b) return; b.disabled = on; if (label) b.textContent = on ? 'Please wait…' : label; }

async function doLogin() {
  const email = $id('lE')?.value.trim().toLowerCase();
  const pass = $id('lP')?.value;
  authError('');
  if (!email || !pass) return authError('Please enter your email and password.');
  if (!validEmail(email)) return authError('That email address doesn’t look right.');
  authBusy(true, 'Login');
  try {
    const user = await DB.findUser(email);
    if (!user) { authBusy(false, 'Login'); return authError('No account with this email. Create one first?'); }
    const chk = await checkPassword(user, pass);
    if (chk.insecure) { authBusy(false, 'Login'); return authError('Please open the site with https:// to login.'); }
    if (!chk.ok) { authBusy(false, 'Login'); return authError('Wrong password. Please try again.'); }
    let avatar = user.avatar || '';
    const patch = {};
    if (chk.upgrade) { const h = await hashPassword(pass, user.email); if (h) patch.password = h; }
    if (avatar.length > 40000) { avatar = await shrinkDataUrl(avatar); patch.avatar = avatar; }
    if (Object.keys(patch).length) DB.updateUser(user.email, patch).catch(() => {});
    saveSession({ name: user.name, email: user.email, phone: user.phone || '', avatar });
    afterAuth('Welcome back, ' + (user.name || '').split(' ')[0] + '! 👋');
  } catch (e) {
    console.error(e); authBusy(false, 'Login'); authError('Could not login right now. Check your internet and try again.');
  }
}

async function doRegister() {
  const name = $id('rN')?.value.trim();
  const email = $id('rE')?.value.trim().toLowerCase();
  const phone = normPhone($id('rPh')?.value);
  const pass = $id('rP')?.value;
  authError('');
  if (!name || !email || !phone || !pass) return authError('Please fill in every field.');
  if (!validEmail(email)) return authError('That email address doesn’t look right.');
  if (!validPhone(phone)) return authError('Enter a valid 10-digit mobile number.');
  if (pass.length < 6) return authError('Password must be at least 6 characters.');
  authBusy(true, 'Create account');
  try {
    if (await DB.findUser(email)) { authBusy(false, 'Create account'); return authError('This email is already registered — please login.'); }
    const stored = (await hashPassword(pass, email)) || pass;
    await DB.addUser({ name, email, phone, password: stored });
    saveSession({ name, email, phone, avatar: '' });
    afterAuth('Welcome, ' + name.split(' ')[0] + '! 🎉');
  } catch (e) {
    console.error(e); authBusy(false, 'Create account'); authError('Registration failed. Please try again.');
  }
}

function afterAuth(msg) {
  closeAuth();
  updateUserBtn();
  showToast(msg);
  if (typeof startNotifPolling === 'function') startNotifPolling();
  window.dispatchEvent(new CustomEvent('auth:change'));
}

function doLogout() {
  closeMobileMenu && closeMobileMenu();
  $id('userMenu')?.classList.remove('open');
  closeAll();
  saveSession(null);
  applyUnread(0);
  updateUserBtn();
  showToast('Logged out');
  window.dispatchEvent(new CustomEvent('auth:change'));
}
