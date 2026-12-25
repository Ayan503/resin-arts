// ═══════════════════════════════════════════
// REVIEWS.JS — Customer reviews
// ═══════════════════════════════════════════
'use strict';

async function loadAndRenderReviews() {
  try {
    const reviews = await DB.getApprovedReviews();
    await renderReviews(reviews);
  } catch (e) {
    console.error('Reviews load failed:', e);
    const g = $id('reviewsGrid');
    if (g) g.innerHTML = '<div style="text-align:center;padding:30px;color:var(--muted);grid-column:1/-1">Reviews could not be loaded right now.</div>';
  }
}

async function renderReviews(reviews) {
  const grid = $id('reviewsGrid'); if (!grid) return;
  const ratingEl = $id('avgRating');
  if (!reviews || !reviews.length) {
    if (ratingEl) ratingEl.textContent = 'Be the first to review';
    grid.innerHTML = `<div style="text-align:center;padding:40px;color:var(--muted);grid-column:1/-1"><div style="font-size:44px;margin-bottom:12px">💬</div><p>No reviews yet — be the first to share your experience!</p></div>`;
    return;
  }
  const avg = (reviews.reduce((s, r) => s + (r.rating || 5), 0) / reviews.length).toFixed(1);
  if (ratingEl) ratingEl.innerHTML = `<span style="color:#e9a50c">★</span> <b>${avg}</b> / 5 &nbsp;·&nbsp; ${reviews.length} review${reviews.length > 1 ? 's' : ''}`;

  // ONE request for every reviewer's photo (it used to be one request per review, each pulling the whole user row)
  const emails = [...new Set(reviews.map(r => (r.customer_email || '').toLowerCase()).filter(Boolean))];
  const avatars = {};
  if (emails.length) {
    try { (await DB.getAvatars(emails)).forEach(u => { avatars[(u.email || '').toLowerCase()] = u.avatar || ''; }); } catch (e) { console.warn(e); }
  }

  grid.innerHTML = reviews.map((r, i) => {
    const name = r.customer_name || 'Customer';
    const av = avatars[(r.customer_email || '').toLowerCase()];
    return `<article class="review-card" style="animation-delay:${Math.min(i, 8) * 0.05}s">
      <div class="review-header">
        <div class="reviewer-avatar">${av ? `<img src="${esc(av)}" alt="" loading="lazy" onerror="this.parentNode.innerHTML='<div class=avatar-placeholder>${esc(name[0].toUpperCase())}</div>'">` : `<div class="avatar-placeholder">${esc(name[0].toUpperCase())}</div>`}</div>
        <div class="reviewer-info"><div class="reviewer-name">${esc(name)}</div><div class="reviewer-date">${fmtDate(r.created_at)}</div></div>
        <div class="review-stars" aria-label="${r.rating || 5} out of 5 stars">${'★'.repeat(r.rating || 5)}</div>
      </div>
      ${r.product_name ? `<div class="review-product">📦 ${esc(r.product_name)}</div>` : ''}
      ${r.comment ? `<div class="review-comment">“${esc(r.comment)}”</div>` : ''}
      ${r.photo ? `<img class="review-photo" src="${esc(r.photo)}" alt="Photo shared by ${esc(name)}" loading="lazy" onerror="this.style.display='none'">` : ''}
    </article>`;
  }).join('');
}

function fmtDate(str) {
  if (!str) return '';
  try { return new Date(str).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }); } catch { return ''; }
}

let rvPhotoData = '';
function openReviewModal() {
  const s = getSession();
  rvPhotoData = '';
  $id('reviewModalBox').innerHTML = `
    <div class="modal-head"><h2>Leave a review ⭐</h2><button class="btn-close" onclick="closeReviewModal()" aria-label="Close">×</button></div>
    <div class="form-group"><label for="rvName">Your name *</label><input type="text" id="rvName" value="${esc(s ? s.name : '')}" placeholder="Your name" maxlength="60" autocomplete="name"></div>
    <div class="form-group"><label for="rvProduct">Which product did you buy?</label><input type="text" id="rvProduct" list="rvProductList" placeholder="e.g. Ocean Frame" maxlength="80">
      <datalist id="rvProductList">${(typeof allProducts !== 'undefined' ? allProducts : []).map(p => `<option value="${esc(p.name)}">`).join('')}</datalist></div>
    <div class="form-group"><label>Your rating *</label>
      <div class="star-picker" id="starPicker" role="radiogroup" aria-label="Rating">
        ${[1, 2, 3, 4, 5].map(n => `<button type="button" class="star-btn selected" onclick="pickStar(${n})" data-star="${n}" aria-label="${n} star${n > 1 ? 's' : ''}">★</button>`).join('')}
      </div><input type="hidden" id="rvRating" value="5"></div>
    <div class="form-group"><label for="rvComment">Your review *</label>
      <textarea id="rvComment" maxlength="800" placeholder="Tell others about the quality, packaging, how it looked in real life…"></textarea></div>
    <div class="form-group"><label>Add a photo <span class="opt">(optional — show off your purchase!)</span></label>
      <div class="upload-area-rv" id="rvUpload"><input type="file" id="rvPhoto" accept="image/*" onchange="previewRvPhoto(this)">
        <div style="font-size:28px;margin-bottom:4px">📸</div><p>Tap to upload your photo</p></div>
      <img id="rvPhotoPreview" style="width:100%;border-radius:12px;margin-top:8px;display:none;max-height:190px;object-fit:cover" alt="Preview"></div>
    <div class="form-error" id="rvErr" role="alert"></div>
    <p style="font-size:12px;color:var(--muted);margin-bottom:14px">💛 Reviews are published after Priya approves them.</p>
    <div class="modal-actions"><button class="btn-cancel" onclick="closeReviewModal()">Cancel</button>
      <button class="btn-place-order" id="submitRvBtn" onclick="submitReview()">Submit review ✓</button></div>`;
  $id('reviewModal').classList.add('show'); $id('overlay').classList.add('show');
}

function pickStar(n) {
  $id('rvRating').value = n;
  document.querySelectorAll('#starPicker .star-btn').forEach((b, i) => b.classList.toggle('selected', i < n));
}

async function previewRvPhoto(input) {
  const f = input.files[0]; if (!f) return;
  try {
    rvPhotoData = await compressImage(f, { max: 900, quality: 0.8 });
    const img = $id('rvPhotoPreview'); img.src = rvPhotoData; img.style.display = 'block';
    $id('rvUpload').querySelector('p').textContent = 'Photo added — tap to change';
  } catch { showToast('Please choose an image file', 'error'); input.value = ''; }
}

async function submitReview() {
  const s = getSession();
  const name = $id('rvName').value.trim();
  const product = $id('rvProduct').value.trim();
  const rating = parseInt($id('rvRating').value) || 5;
  const comment = $id('rvComment').value.trim();
  const err = (m) => { const e = $id('rvErr'); e.textContent = m; e.style.display = m ? 'block' : 'none'; };
  err('');
  if (!name) return err('Please enter your name.');
  if (comment.length < 5) return err('Please write a few words about your experience.');
  const btn = $id('submitRvBtn'); btn.textContent = 'Submitting…'; btn.disabled = true;
  try {
    await DB.addReview({ customer_name: name, product_name: product, rating, comment, photo: rvPhotoData || '', approved: false, customer_email: s ? s.email : '' });
    $id('reviewModalBox').innerHTML = `<div style="text-align:center;padding:26px 14px">
      <div style="font-size:56px;margin-bottom:14px">🙏</div>
      <h3 style="font-family:var(--font-head);color:var(--brown);font-size:24px;margin-bottom:8px">Thank you, ${esc(name)}!</h3>
      <p style="color:var(--muted);font-size:14px;line-height:1.7">Your review was submitted and will appear after approval.<br>We truly appreciate your feedback 💛</p>
      <button class="btn-place-order" onclick="closeReviewModal()" style="width:auto;padding:12px 30px;margin-top:20px">Close</button></div>`;
  } catch (e) {
    console.error(e); err('Could not submit your review. Please try again.');
    btn.textContent = 'Submit review ✓'; btn.disabled = false;
  }
}

function closeReviewModal() {
  $id('reviewModal').classList.remove('show');
  if (!document.querySelector('.modal-overlay.show, .drawer.show')) $id('overlay').classList.remove('show');
}
