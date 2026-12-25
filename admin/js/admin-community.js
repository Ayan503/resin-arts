'use strict';
/* ═══════════════════════════════════════════════════════════
   ADMIN PANEL — community feed, stories, media library,
   broadcast notifications, games.
   (depends on helpers from admin.js: $, escAdm, ACT, showToast,
    shrinkImage, readFileB64, tableMissing, kbOf, dtShort, dShort)
═══════════════════════════════════════════════════════════ */
const ADMIN_EMAIL = 'admin@resinaurabypryia.com';   // the official-post author used by the community feed
const inList = (ids) => 'in.(' + ids.map(i => encodeURIComponent(i)).join(',') + ')';
const countBy = (rows, k) => { const m = {}; rows.forEach(r => { m[r[k]] = (m[r[k]] || 0) + 1; }); return m; };
const avatarBubble = (name, size = 36) => `<div style="width:${size}px;height:${size}px;border-radius:50%;background:var(--warm);display:flex;align-items:center;justify-content:center;font-size:${Math.round(size * .4)}px;font-weight:700;color:var(--amber);flex-shrink:0">${escAdm((name || '?').trim()[0] || '?').toUpperCase()}</div>`;
const loadingBox = (t = 'Loading…') => `<div style="text-align:center;padding:36px;color:var(--muted)">⏳ ${t}</div>`;
const emptyBox = (icon, t) => `<div class="empty-state"><div class="icon">${icon}</div><p>${t}</p></div>`;
const modalHead = (t) => `<div class="modal-header"><h3>${t}</h3><button class="btn-close" onclick="closeOrderModal()" aria-label="Close">×</button></div>`;

/* ══════════ COMMUNITY (posts + stories) ══════════ */
let commTab = 'posts', adminPosts = [], adminStories = [];
function renderCommunityPage() {
  const el = $('communityContent');
  el.innerHTML = `
    <div style="display:flex;gap:8px;margin-bottom:16px;flex-wrap:wrap">
      <button class="btn-add" data-act="commTab" data-id="posts" id="ctabPosts">📝 Posts</button>
      <button class="btn-add" data-act="commTab" data-id="stories" id="ctabStories">🌟 Stories</button>
      <a href="../community.html" target="_blank" rel="noopener" class="btn-add" style="text-decoration:none;margin-left:auto;background:var(--brown)">🌸 Open feed ↗</a>
    </div><div id="communityTabContent">${loadingBox()}</div>`;
  ACT.commTab(commTab);
}
ACT.commTab = (tab) => {
  commTab = tab;
  $('ctabPosts').style.background = tab === 'posts' ? 'var(--amber)' : 'var(--muted)';
  $('ctabStories').style.background = tab === 'stories' ? 'var(--amber)' : 'var(--muted)';
  (tab === 'posts' ? renderAdminPosts : renderAdminStories)($('communityTabContent'));
};

/* which posts carry a photo / video — ids only, so nothing heavy is downloaded */
async function mediaFlags(ids, table, idCol) {
  const out = { image: new Set(), video: new Set() };
  if (!ids.length) return out;
  try {
    const f = idCol + '=' + inList(ids);
    const [img, vid] = await Promise.all([
      sbAll(`${table}?select=${idCol}&image=not.is.null&${f}`, 1000, 5).catch(() => []),
      table === 'post_media' ? sbAll(`${table}?select=${idCol}&video=not.is.null&${f}`, 1000, 5).catch(() => []) : Promise.resolve([]),
    ]);
    img.forEach(r => out.image.add(String(r[idCol]))); vid.forEach(r => out.video.add(String(r[idCol])));
  } catch (e) {}
  return out;
}
function postRows(posts, flags, cc) {
  return posts.map(p => {
    const id = String(p.id), hasV = flags.video.has(id), hasI = flags.image.has(id);
    const txt = p.text ? escAdm(p.text.length > 90 ? p.text.slice(0, 90) + '…' : p.text) : '<em style="color:var(--muted)">No text</em>';
    return `<tr>
      <td><strong style="font-size:13px">${escAdm(p.author_name || 'Unknown')}${p.is_official ? ' <span class="tag tag-confirmed" style="font-size:9px">OFFICIAL</span>' : ''}</strong><div style="font-size:11px;color:var(--muted)">${escAdm(p.author_email || '')}</div></td>
      <td style="max-width:230px;font-size:13px">${txt}</td>
      <td style="font-size:12px;white-space:nowrap">${hasV ? '🎬 Video' : hasI ? '📷 Photo' : '—'}</td>
      <td style="text-align:center"><strong>${+p.likes || 0}</strong></td>
      <td style="text-align:center"><strong>${cc[id] != null ? cc[id] : (+p.comments_count || 0)}</strong></td>
      <td style="font-size:12px;color:var(--muted);white-space:nowrap">${dShort(p.created_at)}</td>
      <td style="white-space:nowrap"><button class="btn-sm btn-view" data-act="viewPost" data-id="${escAdm(id)}">Open</button>
        <button class="btn-sm btn-danger" data-act="deletePost" data-id="${escAdm(id)}" style="margin-left:4px">Delete</button></td></tr>`;
  }).join('');
}
async function renderAdminPosts(el) {
  el.innerHTML = loadingBox('Loading posts…');
  try {
    adminPosts = await sb('community_posts?select=id,author_email,author_name,text,likes,shares,comments_count,is_official,created_at&order=created_at.desc&limit=200');
    if (!adminPosts.length) { el.innerHTML = `<div class="section-card">${emptyBox('🌸', 'No posts yet')}</div>`; return; }
    const ids = adminPosts.map(p => p.id);
    const [flags, cmts] = await Promise.all([mediaFlags(ids, 'post_media', 'post_id'), sbAll('community_comments?select=post_id&post_id=' + inList(ids), 1000, 10).catch(() => null)]);
    const cc = cmts ? countBy(cmts, 'post_id') : {};
    if (cmts) adminPosts.forEach(p => { if (cc[p.id] == null) cc[p.id] = 0; });
    el.innerHTML = `<div class="section-card"><div class="section-card-header"><span class="section-card-title">Community posts (${adminPosts.length})</span></div>
      <div class="table-wrap"><table><thead><tr><th>Author</th><th>Post</th><th>Media</th><th>Likes</th><th>Comments</th><th>Date</th><th>Actions</th></tr></thead>
      <tbody>${postRows(adminPosts, flags, cc)}</tbody></table></div></div>`;
  } catch (e) { el.innerHTML = `<div class="section-card">${emptyBox('⚠️', 'Could not load posts.<br><small>' + escAdm(e.message).slice(0, 160) + '</small>')}</div>`; }
}
ACT.viewPost = async (id) => {
  const p = adminPosts.find(x => String(x.id) === String(id)) || officialPosts.find(x => String(x.id) === String(id)); if (!p) return;
  $('orderModalBox').innerHTML = modalHead('Post') + loadingBox();
  $('orderModal').classList.add('show');
  let media = [], cs = [];
  try { [media, cs] = await Promise.all([sb(`post_media?post_id=eq.${p.id}&select=image,video`).catch(() => []), sb('community_comments?post_id=eq.' + p.id + '&order=created_at.asc')]); } catch (e) {}
  const m = media[0] || {};
  $('orderModalBox').innerHTML = modalHead('Post') + `
    <div style="font-size:13px;margin-bottom:8px"><strong>${escAdm(p.author_name || '')}</strong> <span style="color:var(--muted)">${escAdm(p.author_email || '')} · ${dtShort(p.created_at)}</span></div>
    ${p.text ? `<p style="font-size:14px;line-height:1.55;white-space:pre-line;margin-bottom:10px">${escAdm(p.text)}</p>` : ''}
    ${m.image ? `<img src="${escAdm(m.image)}" alt="" style="max-width:100%;max-height:50vh;border-radius:12px;display:block;margin:0 auto 12px">` : ''}
    ${m.video ? `<video src="${escAdm(m.video)}" controls style="max-width:100%;max-height:50vh;border-radius:12px;display:block;margin:0 auto 12px"></video>` : ''}
    <div style="font-weight:700;font-size:13px;margin:6px 0">💬 Comments (${cs.length})</div>
    ${cs.length ? cs.map(c => `<div style="display:flex;gap:10px;padding:9px 0;border-top:1px solid var(--warm)"><div style="flex:1;min-width:0">
      <strong style="font-size:13px">${escAdm(c.author_name || 'User')}</strong><span style="font-size:11px;color:var(--muted);margin-left:6px">${escAdm(c.author_email || '')}</span>
      <p style="font-size:13px;margin-top:3px;word-break:break-word">${escAdm(c.text)}</p></div>
      <button class="btn-sm btn-danger" data-act="deleteComment" data-id="${escAdm(c.id)}" data-post="${escAdm(p.id)}" style="align-self:flex-start">Del</button></div>`).join('') : '<p style="font-size:13px;color:var(--muted);padding:8px 0">No comments yet.</p>'}`;
};
ACT.deleteComment = (id, b) => deleteComment(id, b.dataset.post);
async function deleteComment(cid, pid) {
  if (!confirm('Delete this comment?')) return;
  try {
    await sb('community_comments?id=eq.' + cid, { method: 'DELETE', prefer: 'return=minimal' });
    const left = await sb('community_comments?select=id&post_id=eq.' + pid).catch(() => null);
    if (left) { await sb('community_posts?id=eq.' + pid, { method: 'PATCH', body: JSON.stringify({ comments_count: left.length }), prefer: 'return=minimal' }).catch(() => {}); const p = adminPosts.find(x => String(x.id) === String(pid)); if (p) p.comments_count = left.length; }
    showToast('Comment deleted'); ACT.viewPost(pid);
  } catch (e) { showToast('Error deleting comment', 'error'); }
}
ACT.deletePost = async (id) => {
  if (!confirm('Delete this post with all its comments and media?')) return;
  try {
    for (const t of ['post_media?post_id', 'community_comments?post_id']) await sb(t + '=eq.' + id, { method: 'DELETE', prefer: 'return=minimal' }).catch(() => {});
    await sb('community_posts?id=eq.' + id, { method: 'DELETE', prefer: 'return=minimal' });
    showToast('Post deleted');
    if ($('page-community').classList.contains('active')) renderAdminPosts($('communityTabContent')); else loadOfficialPosts();
  } catch (e) { showToast('Error: ' + String(e.message).slice(0, 100), 'error'); }
};

/* ── stories ── */
async function renderAdminStories(el) {
  el.innerHTML = loadingBox('Loading stories…');
  try {
    adminStories = await sb('community_stories?select=id,author_email,author_name,type,text,bg_idx,likes,created_at,expires_at&order=created_at.desc&limit=100');
    if (!adminStories.length) { el.innerHTML = `<div class="section-card">${emptyBox('🌟', 'No stories yet')}</div>`; return; }
    const ids = adminStories.map(s => s.id);
    const [vw, cm, md] = await Promise.all([
      sbAll('story_viewers?select=story_id&story_id=' + inList(ids), 1000, 10).catch(() => []),
      sbAll('story_comments?select=story_id&story_id=' + inList(ids), 1000, 10).catch(() => []),
      mediaFlags(ids, 'story_media', 'story_id')]);
    const vc = countBy(vw, 'story_id'), cc = countBy(cm, 'story_id'), now = Date.now();
    el.innerHTML = `<div class="section-card"><div class="section-card-header"><span class="section-card-title">Stories (${adminStories.length})</span>
      <span style="font-size:12px;color:var(--muted)">You can see everything — members only see their own story’s stats.</span></div>
      <div class="table-wrap"><table><thead><tr><th>Author</th><th>Story</th><th>❤️ Likes</th><th>💬 Comments</th><th>👁 Viewers</th><th>Posted</th><th>Status</th><th>Actions</th></tr></thead><tbody>
      ${adminStories.map(st => {
        const exp = new Date(st.expires_at) < now, id = escAdm(st.id), hasImg = md.image.has(String(st.id));
        return `<tr style="${exp ? 'opacity:.55' : ''}">
          <td><strong style="font-size:13px">${escAdm(st.author_name || '?')}</strong><div style="font-size:11px;color:var(--muted)">${escAdm(st.author_email || '')}</div></td>
          <td style="max-width:180px;font-size:12px">${hasImg ? `<button class="btn-sm btn-view" data-act="viewStoryImg" data-id="${id}">📷 View photo</button>` : '✍️ Text'}${st.text ? `<div style="margin-top:4px;color:var(--muted)">${escAdm(st.text.slice(0, 50))}</div>` : ''}</td>
          <td style="text-align:center"><strong>${+st.likes || 0}</strong></td>
          <td style="text-align:center"><strong>${cc[st.id] || 0}</strong>${cc[st.id] ? `<button class="btn-sm btn-view" data-act="storyComments" data-id="${id}" style="display:block;margin:3px auto 0">view</button>` : ''}</td>
          <td style="text-align:center"><strong>${vc[st.id] || 0}</strong>${vc[st.id] ? `<button class="btn-sm btn-view" data-act="storyViewers" data-id="${id}" style="display:block;margin:3px auto 0">view</button>` : ''}</td>
          <td style="font-size:11px;color:var(--muted);white-space:nowrap">${dtShort(st.created_at)}</td>
          <td><span class="tag ${exp ? 'tag-cancelled' : 'tag-delivered'}" style="font-size:10px">${exp ? 'Expired' : 'Live'}</span></td>
          <td><button class="btn-sm btn-danger" data-act="deleteStory" data-id="${id}">Delete</button></td></tr>`;
      }).join('')}</tbody></table></div></div>`;
  } catch (e) { el.innerHTML = `<div class="section-card">${emptyBox('⚠️', 'Could not load stories.<br><small>' + escAdm(e.message).slice(0, 160) + '</small>')}</div>`; }
}
ACT.viewStoryImg = async (id) => {
  $('orderModalBox').innerHTML = modalHead('Story photo') + loadingBox(); $('orderModal').classList.add('show');
  try { const r = await sb(`story_media?story_id=eq.${id}&select=image&limit=1`); $('orderModalBox').innerHTML = modalHead('Story photo') + (r[0] && r[0].image ? `<div style="text-align:center"><img src="${escAdm(r[0].image)}" alt="" style="max-width:100%;max-height:65vh;border-radius:12px"></div>` : '<p style="text-align:center;color:var(--muted);padding:20px">No photo found</p>'); }
  catch (e) { $('orderModalBox').innerHTML = modalHead('Story photo') + '<p style="color:var(--danger);padding:16px">Could not load</p>'; }
};
ACT.storyComments = async (id) => {
  $('orderModalBox').innerHTML = modalHead('Story comments') + loadingBox(); $('orderModal').classList.add('show');
  try {
    const cs = await sb('story_comments?story_id=eq.' + id + '&order=created_at.asc');
    $('orderModalBox').innerHTML = modalHead(`💬 Story comments (${cs.length})`) + (cs.length ? cs.map(c => `<div style="display:flex;gap:10px;padding:9px 0;border-bottom:1px solid var(--warm)"><div style="flex:1;min-width:0">
      <strong style="font-size:13px">${escAdm(c.author_name || 'User')}</strong><span style="font-size:11px;color:var(--muted);margin-left:6px">${escAdm(c.author_email || '')}</span>
      <p style="font-size:13px;margin:3px 0;word-break:break-word">${escAdm(c.text)}</p><span style="font-size:10px;color:var(--muted)">${dtShort(c.created_at)}</span></div>
      <button class="btn-sm btn-danger" data-act="delStoryComment" data-id="${escAdm(c.id)}" data-story="${escAdm(id)}" style="align-self:flex-start">Del</button></div>`).join('') : '<p style="text-align:center;color:var(--muted);padding:20px">No comments yet</p>');
  } catch (e) { $('orderModalBox').innerHTML = modalHead('Story comments') + `<p style="color:var(--danger);padding:16px">${escAdm(e.message)}</p>`; }
};
ACT.delStoryComment = async (id, b) => {
  if (!confirm('Delete this comment?')) return;
  try { await sb('story_comments?id=eq.' + id, { method: 'DELETE', prefer: 'return=minimal' }); showToast('Comment deleted'); ACT.storyComments(b.dataset.story); } catch (e) { showToast('Error', 'error'); }
};
ACT.storyViewers = async (id) => {
  $('orderModalBox').innerHTML = modalHead('Viewers') + loadingBox(); $('orderModal').classList.add('show');
  try {
    const vs = await sb('story_viewers?story_id=eq.' + id + '&order=viewed_at.asc');
    $('orderModalBox').innerHTML = modalHead(`👁 Story viewers (${vs.length})`) + (vs.length ? vs.map(v => `<div style="display:flex;align-items:center;gap:10px;padding:9px 0;border-bottom:1px solid var(--warm)">${avatarBubble(v.viewer_name || v.viewer_email)}
      <div style="min-width:0"><div style="font-size:13px;font-weight:600">${escAdm(v.viewer_name || '?')}</div><div style="font-size:11px;color:var(--muted)">${escAdm(v.viewer_email || '')}</div><div style="font-size:10px;color:var(--muted)">${dtShort(v.viewed_at)}</div></div></div>`).join('') : '<p style="text-align:center;color:var(--muted);padding:20px">No viewers yet</p>');
  } catch (e) { $('orderModalBox').innerHTML = modalHead('Viewers') + `<p style="color:var(--danger);padding:16px">${escAdm(e.message)}</p>`; }
};
ACT.deleteStory = async (id) => {
  if (!confirm('Delete this story (with its comments and viewers)?')) return;
  try {
    for (const t of ['story_media', 'story_comments', 'story_viewers']) await sb(t + '?story_id=eq.' + id, { method: 'DELETE', prefer: 'return=minimal' }).catch(() => {});
    await sb('community_stories?id=eq.' + id, { method: 'DELETE', prefer: 'return=minimal' });
    showToast('Story deleted'); renderAdminStories($('communityTabContent'));
  } catch (e) { showToast('Error: ' + String(e.message).slice(0, 100), 'error'); }
};

/* ══════════ MEDIA LIBRARY + OFFICIAL POSTS ══════════ */
let mediaItems = [], officialPosts = [], official = { type: null, data: null };
const MAX_UPLOAD = 20 * 1024 * 1024;
function renderMediaPage() {
  official = { type: null, data: null };
  $('mediaContent').innerHTML = `
  <div class="section-card" style="margin-bottom:20px">
    <div class="section-card-header"><span class="section-card-title">📝 Post to the community feed</span><span style="font-size:12px;color:var(--muted)">Appears as an official post from the shop</span></div>
    <textarea id="officialPostText" placeholder="Write your post…" maxlength="1000" style="width:100%;border:1.5px solid var(--warm);border-radius:12px;padding:12px;font:inherit;font-size:14px;resize:vertical;min-height:84px;outline:none;margin-bottom:12px"></textarea>
    <div style="display:flex;gap:10px;margin-bottom:12px;flex-wrap:wrap">
      <label class="pick-btn">📷 Attach photo<input type="file" id="officialImgInput" accept="image/*" style="display:none" data-change="pickOfficial" data-id="image"></label>
      <label class="pick-btn">🎬 Attach video<input type="file" id="officialVideoInput" accept="video/*" style="display:none" data-change="pickOfficial" data-id="video"></label>
    </div>
    <div id="officialMediaPreview" style="display:none;margin-bottom:12px;position:relative;width:max-content;max-width:100%"></div>
    <button class="btn-add" id="officialPostBtn" data-act="submitOfficial" style="border-radius:20px;padding:10px 26px">Post to feed 🌸</button>
  </div>
  <div class="section-card" style="margin-bottom:20px">
    <div class="section-card-header"><span class="section-card-title">📤 Upload to library</span></div>
    <p style="font-size:13px;color:var(--muted);margin-bottom:12px">Keep pictures, videos or audio here and re-use them in posts. Pictures are made smaller automatically.</p>
    <div id="uploadDropzone" style="border:2px dashed var(--warm);border-radius:14px;padding:30px 16px;text-align:center;position:relative">
      <input type="file" id="mediaFileInput" accept="image/*,video/*,audio/*" multiple style="position:absolute;inset:0;opacity:0;cursor:pointer;width:100%;height:100%" data-change="uploadMedia">
      <div style="font-size:36px;margin-bottom:8px">📁</div><div style="font-weight:600;margin-bottom:3px">Click or drag files here</div>
      <div style="font-size:12px;color:var(--muted)">JPG / PNG · MP4 · MP3 — max 20 MB each</div></div>
    <div id="uploadProgress" style="display:none;margin-top:12px"><div style="background:var(--warm);border-radius:10px;overflow:hidden;height:8px"><div id="uploadBar" style="height:100%;background:var(--amber);width:0%;transition:width .3s"></div></div>
      <div id="uploadStatus" style="text-align:center;font-size:13px;color:var(--muted);margin-top:6px"></div></div>
  </div>
  <div class="section-card" style="margin-bottom:20px"><div class="section-card-header"><span class="section-card-title">🖼 Library</span><span id="mediaCount" style="font-size:13px;color:var(--muted)"></span></div>
    <div id="mediaGrid" style="display:grid;grid-template-columns:repeat(auto-fill,minmax(140px,1fr));gap:12px;padding:4px 0 8px">${loadingBox()}</div></div>
  <div class="section-card"><div class="section-card-header"><span class="section-card-title">📋 Official posts</span></div><div id="officialPostsTable">${loadingBox()}</div></div>`;
  const dz = $('uploadDropzone');
  dz.addEventListener('dragover', (e) => { e.preventDefault(); dz.style.borderColor = 'var(--amber)'; });
  dz.addEventListener('dragleave', () => { dz.style.borderColor = 'var(--warm)'; });
  dz.addEventListener('drop', (e) => { e.preventDefault(); dz.style.borderColor = 'var(--warm)'; uploadFiles(e.dataTransfer.files); });
  loadMedia(); loadOfficialPosts();
}
ACT.pickOfficial = async (type, input) => {
  const f = input.files[0]; if (!f) return;
  if (f.size > MAX_UPLOAD) { showToast('File must be under 20 MB', 'error'); input.value = ''; return; }
  try {
    const data = type === 'image' ? await shrinkImage(f, { max: 1280, quality: .82 }) : await readFileB64(f);
    setOfficialMedia(type, data);
    (type === 'image' ? $('officialVideoInput') : $('officialImgInput')).value = '';
  } catch (e) { showToast('Could not read that file', 'error'); }
};
function setOfficialMedia(type, data) {
  official = { type, data };
  const prev = $('officialMediaPreview'); prev.style.display = 'block';
  prev.innerHTML = (type === 'image' ? `<img src="${escAdm(data)}" alt="" style="max-width:220px;max-height:150px;border-radius:10px;object-fit:cover;display:block">` : `<video src="${escAdm(data)}" style="max-width:240px;max-height:150px;border-radius:10px;display:block" controls></video>`)
    + `<button type="button" data-act="clearOfficial" aria-label="Remove" style="position:absolute;top:4px;right:4px;background:rgba(0,0,0,.6);color:#fff;border:none;border-radius:50%;width:26px;height:26px;cursor:pointer;font-size:14px">×</button>`;
}
ACT.clearOfficial = () => { official = { type: null, data: null }; const p = $('officialMediaPreview'); p.style.display = 'none'; p.innerHTML = ''; $('officialImgInput').value = ''; $('officialVideoInput').value = ''; };
ACT.submitOfficial = async () => {
  const txt = $('officialPostText').value.trim();
  if (!txt && !official.data) { showToast('Add some text or a photo/video', 'error'); return; }
  const btn = $('officialPostBtn'); btn.disabled = true; btn.textContent = 'Posting…';
  let newId = null;
  try {
    const r = await sb('community_posts', { method: 'POST', body: JSON.stringify({ author_email: ADMIN_EMAIL, author_name: '✨ Resin Aura By Priya', author_avatar: null, text: txt || null, likes: 0, shares: 0, comments_count: 0, is_official: true, created_at: new Date().toISOString() }) });
    newId = r && r[0] && r[0].id;
    if (official.data && newId) await sb('post_media', { method: 'POST', prefer: 'return=minimal', body: JSON.stringify({ post_id: newId, image: official.type === 'image' ? official.data : null, video: official.type === 'video' ? official.data : null }) });
    $('officialPostText').value = ''; ACT.clearOfficial();
    showToast('Posted to the community 🌸'); loadOfficialPosts();
  } catch (e) {
    if (newId) sb('community_posts?id=eq.' + newId, { method: 'DELETE', prefer: 'return=minimal' }).catch(() => {});   // don't leave a post without its photo
    showToast('Could not post: ' + String(e.message).slice(0, 100), 'error');
  } finally { btn.disabled = false; btn.textContent = 'Post to feed 🌸'; }
};
async function loadOfficialPosts() {
  const el = $('officialPostsTable'); if (!el) return;
  try {
    officialPosts = await sb('community_posts?select=id,author_email,author_name,text,likes,shares,comments_count,is_official,created_at&is_official=eq.true&order=created_at.desc&limit=30');
    if (!officialPosts.length) { el.innerHTML = '<p style="text-align:center;padding:20px;color:var(--muted)">No official posts yet</p>'; return; }
    const flags = await mediaFlags(officialPosts.map(p => p.id), 'post_media', 'post_id');
    el.innerHTML = `<div class="table-wrap"><table><thead><tr><th>Author</th><th>Post</th><th>Media</th><th>Likes</th><th>Comments</th><th>Date</th><th>Actions</th></tr></thead><tbody>${postRows(officialPosts, flags, {})}</tbody></table></div>`;
  } catch (e) { el.innerHTML = '<p style="text-align:center;padding:16px;color:var(--muted)">Could not load posts</p>'; }
}

/* library */
let mediaObserver = null;
async function loadMedia() {
  const grid = $('mediaGrid'); if (!grid) return;
  try { mediaItems = await sb('community_media?select=id,name,type,size,created_at&order=created_at.desc&limit=200'); }
  catch (e) { mediaItems = []; grid.innerHTML = `<div style="text-align:center;padding:24px;color:var(--muted);grid-column:1/-1">${tableMissing(e) ? SETUP_HINT : 'Could not load the library'}</div>`; $('mediaCount').textContent = ''; return; }
  $('mediaCount').textContent = mediaItems.length + ' file' + (mediaItems.length === 1 ? '' : 's');
  if (!mediaItems.length) { grid.innerHTML = '<div style="text-align:center;padding:24px;color:var(--muted);grid-column:1/-1">Nothing here yet — upload your first file 📁</div>'; return; }
  grid.innerHTML = mediaItems.map(m => {
    const id = escAdm(m.id), t = m.type;
    const thumb = t === 'image' ? `<div class="m-thumb" data-mid="${id}" style="background:var(--warm)"></div>`
      : `<div class="m-thumb" style="background:linear-gradient(135deg,var(--brown),var(--amber));color:#fff;font-size:34px">${t === 'video' ? '🎬' : '🎵'}</div>`;
    return `<div style="background:#fff;border-radius:12px;border:1px solid var(--warm);overflow:hidden">${thumb}
      <div style="padding:8px"><div style="font-size:11px;color:var(--muted);overflow:hidden;text-overflow:ellipsis;white-space:nowrap;margin-bottom:2px" title="${escAdm(m.name)}">${escAdm(m.name)}</div>
      <div style="font-size:10px;color:var(--muted);margin-bottom:6px">${m.size ? Math.round(m.size / 1024) + ' KB' : ''}</div>
      <div style="display:flex;gap:4px">${t !== 'audio' ? `<button class="btn-sm btn-edit" style="flex:1" data-act="useMedia" data-id="${id}">Use in post</button>` : `<button class="btn-sm btn-edit" style="flex:1" data-act="playMedia" data-id="${id}">▶ Play</button>`}
        <button class="btn-sm btn-danger" data-act="deleteMedia" data-id="${id}" aria-label="Delete">🗑</button></div></div></div>`;
  }).join('');
  if (mediaObserver) mediaObserver.disconnect();
  const load = async (el) => { try { const r = await sb(`community_media?id=eq.${el.dataset.mid}&select=url`); if (r[0] && r[0].url) el.innerHTML = `<img src="${escAdm(r[0].url)}" alt="" style="width:100%;height:100%;object-fit:cover">`; } catch (e) {} };
  if ('IntersectionObserver' in window) { mediaObserver = new IntersectionObserver((es) => es.forEach(en => { if (en.isIntersecting) { mediaObserver.unobserve(en.target); load(en.target); } }), { rootMargin: '200px' }); grid.querySelectorAll('[data-mid]').forEach(el => mediaObserver.observe(el)); }
  else grid.querySelectorAll('[data-mid]').forEach(load);
}
async function mediaUrl(id) { const r = await sb(`community_media?id=eq.${id}&select=url,type`); return r[0]; }
ACT.useMedia = async (id) => {
  try {
    const m = await mediaUrl(id); if (!m) return;
    setOfficialMedia(m.type === 'video' ? 'video' : 'image', m.url);
    $('officialPostText').scrollIntoView({ behavior: 'smooth', block: 'center' }); showToast('Added to your post ✓', 'info');
  } catch (e) { showToast('Could not load that file', 'error'); }
};
ACT.playMedia = async (id) => {
  try { const m = await mediaUrl(id); $('orderModalBox').innerHTML = modalHead('Audio') + `<audio src="${escAdm(m.url)}" controls style="width:100%"></audio>`; $('orderModal').classList.add('show'); } catch (e) { showToast('Could not load that file', 'error'); }
};
ACT.deleteMedia = async (id) => { if (!confirm('Delete this file?')) return; try { await sb('community_media?id=eq.' + id, { method: 'DELETE', prefer: 'return=minimal' }); showToast('Deleted'); loadMedia(); } catch (e) { showToast('Error', 'error'); } };
ACT.uploadMedia = (_, input) => { uploadFiles(input.files).then(() => { input.value = ''; }); };
async function uploadFiles(files) {
  files = [...files]; if (!files.length) return;
  const prog = $('uploadProgress'), bar = $('uploadBar'), stat = $('uploadStatus');
  prog.style.display = 'block'; bar.style.width = '0%';
  let done = 0, ok = 0;
  for (const f of files) {
    stat.textContent = `Uploading ${done + 1}/${files.length}: ${f.name}`;
    try {
      if (f.size > MAX_UPLOAD) throw new Error('over 20 MB');
      const type = f.type.startsWith('video') ? 'video' : f.type.startsWith('audio') ? 'audio' : f.type.startsWith('image') ? 'image' : null;
      if (!type) throw new Error('unsupported file type');
      const url = type === 'image' ? await shrinkImage(f, { max: 1280, quality: .82 }) : await readFileB64(f);
      await sb('community_media', { method: 'POST', prefer: 'return=minimal', body: JSON.stringify({ name: f.name, type, url, size: Math.round(url.length * .75), created_at: new Date().toISOString() }) });
      ok++;
    } catch (e) { showToast(`${f.name}: ${String(e.message).slice(0, 60)}`, 'error'); }
    bar.style.width = Math.round(++done / files.length * 100) + '%';
  }
  stat.textContent = `Done — ${ok} of ${files.length} uploaded.`;
  setTimeout(() => { prog.style.display = 'none'; bar.style.width = '0%'; }, 2200);
  loadMedia();
}

/* ══════════ BROADCAST NOTIFICATIONS ══════════ */
async function broadcastNotif(type, message, refId, refType) {
  const users = await sbAll('users?select=email', 1000, 10);
  const now = new Date().toISOString();
  const rows = [...new Set(users.map(u => (u.email || '').trim()).filter(e => e && e.toLowerCase() !== ADMIN_EMAIL))].map(email => ({
    recipient_email: email, type, actor_name: 'Resin Aura By Priya ✨', actor_avatar: null, actor_email: ADMIN_EMAIL,
    ref_id: refId == null ? null : String(refId), ref_type: refType || null, message, is_read: false, created_at: now }));
  for (let i = 0; i < rows.length; i += 200) await sb('notifications', { method: 'POST', prefer: 'return=minimal', body: JSON.stringify(rows.slice(i, i + 200)) });
  return rows.length;
}
async function notifyNewProduct(name, id) {
  try { const n = await broadcastNotif('new_product', `launched a new product: “${name}” 🎨`, id, 'product'); showToast(`Members notified about the new product (${n}) ✓`, 'info'); }
  catch (e) { showToast('Product saved, but the notification could not be sent', 'error'); }
}
function renderBroadcastPanel() {
  return `<div class="section-card" style="margin-bottom:20px"><div class="section-card-header"><span class="section-card-title">📢 Send a notification to all members</span></div>
    <div style="max-width:520px;padding:4px 0">
      <p style="font-size:13px;color:var(--muted);margin-bottom:12px">Shows in the 🔔 bell of every registered member. Good for offers and news.</p>
      <select id="broadcastType" class="table-search" style="width:100%;margin-bottom:10px"><option value="admin_news">📢 News / announcement</option><option value="offer">🏷️ Offer / discount (opens the Games page)</option></select>
      <textarea id="broadcastMsg" placeholder="e.g. 20% off on all resin items this weekend! 🎉" maxlength="200" style="width:100%;border:1.5px solid var(--warm);border-radius:10px;padding:10px;font:inherit;font-size:14px;resize:vertical;min-height:80px;outline:none;margin-bottom:10px"></textarea>
      <button class="btn-add" data-act="sendBroadcast" style="border-radius:20px;padding:10px 24px">Send to everyone 📢</button></div></div>`;
}
ACT.sendBroadcast = async (_, btn) => {
  const msg = $('broadcastMsg').value.trim(), type = $('broadcastType').value;
  if (!msg) { showToast('Write a message first', 'error'); return; }
  if (!confirm('Send this to every registered member?\n\n“' + msg + '”')) return;
  btn.disabled = true;
  try { const n = await broadcastNotif(type, msg, null, null); $('broadcastMsg').value = ''; showToast(`Sent to ${n} member${n === 1 ? '' : 's'} ✓`); }
  catch (e) { showToast(tableMissing(e) ? 'Notifications table is missing — run the SQL first' : 'Could not send: ' + String(e.message).slice(0, 80), 'error'); }
  finally { btn.disabled = false; }
};

/* ══════════ GAMES ══════════ */
const GAME_NAMES = { spin: '🎯 Spin', scratch: '🎰 Scratch', catch: '🪣 Catch', quiz: '🔤 Quiz', colormix: '🎨 Color Mix', quizwin: '🏁 Quiz reward' };
const DEFAULT_PRIZES = [
  { label: '5% OFF', weight: 30, type: 'coupon', value: 'RESIN5', emoji: '🎁', active: true }, { label: '10% OFF', weight: 20, type: 'coupon', value: 'RESIN10', emoji: '🎊', active: true },
  { label: 'Free Ship', weight: 15, type: 'coupon', value: 'FREESHIP', emoji: '🚚', active: true }, { label: 'Try Again', weight: 25, type: 'none', value: '', emoji: '😅', active: true },
  { label: '15% OFF', weight: 8, type: 'coupon', value: 'RESIN15', emoji: '💎', active: true }, { label: '20% OFF', weight: 2, type: 'coupon', value: 'RESIN20', emoji: '🏆', active: true }];
function prizeRow(p) {
  const inp = 'border:1px solid var(--warm);border-radius:6px;padding:5px;font-size:13px;font-family:inherit;';
  return `<tr class="prize-row">
    <td><input type="text" class="pe" value="${escAdm(p.emoji || '🎁')}" maxlength="4" style="${inp}width:46px;text-align:center" aria-label="Emoji"></td>
    <td><input type="text" class="pl" value="${escAdm(p.label || '')}" maxlength="14" style="${inp}width:100px" aria-label="Label"></td>
    <td><select class="pt" style="${inp}"><option value="coupon" ${p.type === 'coupon' ? 'selected' : ''}>Coupon</option><option value="none" ${p.type !== 'coupon' ? 'selected' : ''}>No prize</option></select></td>
    <td><input type="text" class="pv" value="${escAdm(p.type === 'coupon' ? (p.value || p.code || '') : '')}" ${p.type === 'coupon' ? '' : 'disabled'} placeholder="RESIN10" maxlength="20" style="${inp}width:104px;font-family:ui-monospace,Menlo,monospace;text-transform:uppercase" aria-label="Coupon code"></td>
    <td><input type="number" class="pw" value="${+p.weight || 10}" min="1" max="100" style="${inp}width:56px;text-align:center" aria-label="Chance weight"></td>
    <td style="text-align:center"><input type="checkbox" class="pa" ${p.active !== false ? 'checked' : ''} style="width:17px;height:17px"></td>
    <td><button type="button" class="btn-sm btn-danger" data-act="rmPrize">Remove</button></td></tr>`;
}
async function renderGamesPage() {
  const el = $('gamesContent');
  el.innerHTML = loadingBox();
  let prizes = [], coupons = [], quiz = 'QUIZWIN';
  try { prizes = await sb('game_prizes?order=id.asc'); } catch (e) {}
  try { coupons = await sb('coupons?select=code,active,expires_at,max_uses,used_count&issued_from=is.null'); } catch (e) { try { coupons = await sb('coupons?select=code,active,expires_at,max_uses,used_count'); } catch (e2) { coupons = null; } }
  try { const s = await DB.getSettings(['quiz_coupon']); if ('quiz_coupon' in s) quiz = s.quiz_coupon; } catch (e) {}
  window._gameCoupons = coupons;
  el.innerHTML = `
  <div class="section-card" style="margin-bottom:20px">
    <div class="section-card-header"><span class="section-card-title">🎯 Spin &amp; Scratch prizes</span><button class="btn-add" data-act="savePrizes">Save changes</button></div>
    <p style="font-size:13px;color:var(--muted);padding-bottom:12px;line-height:1.6">The wheel and scratch card pick from this list. A <b>coupon prize</b> uses a code from <b>Coupons &amp; Offers</b> — the player gets their own single-use copy. A higher <b>chance weight</b> means it comes up more often. Prizes whose coupon is switched off are skipped automatically.</p>
    <div class="table-wrap"><table><thead><tr><th>Emoji</th><th>Label</th><th>Type</th><th>Coupon code</th><th>Chance</th><th>On</th><th></th></tr></thead>
      <tbody id="prizesTbody">${(prizes.length ? prizes : DEFAULT_PRIZES).map(prizeRow).join('')}</tbody></table></div>
    <div id="prizeWarn" style="margin-top:10px"></div>
    <div style="margin-top:12px"><button class="btn-add" data-act="addPrize" style="background:none;color:var(--muted);border:1.5px dashed var(--warm)">+ Add prize</button></div>
    ${prizes.length ? '' : '<p style="font-size:12px;color:var(--muted);margin-top:10px">These are the built-in prizes. Press “Save changes” to store your own version.</p>'}
  </div>
  <div class="section-card" style="margin-bottom:20px"><div class="section-card-header"><span class="section-card-title">🔤 Quiz reward</span></div>
    <div style="max-width:420px"><div class="form-group"><label>Coupon for 8+ correct answers</label><input type="text" id="quizCode" value="${escAdm(quiz)}" maxlength="20" placeholder="QUIZWIN" style="text-transform:uppercase;font-family:ui-monospace,Menlo,monospace"></div>
      <button class="btn-add" data-act="saveQuizCode">Save</button><div id="quizWarn" style="margin-top:10px"></div></div></div>
  <div class="section-card"><div class="section-card-header"><span class="section-card-title">📊 Recent scores</span></div><div id="gameScoresTable">${loadingBox()}</div></div>`;
  checkPrizeCoupons(); loadGameScores();
  $('prizesTbody').addEventListener('input', debouncedCheck); $('prizesTbody').addEventListener('change', debouncedCheck); $('quizCode').addEventListener('input', debouncedCheck);
}
let _dc; const debouncedCheck = () => { clearTimeout(_dc); _dc = setTimeout(checkPrizeCoupons, 250); };
function couponIsLive(code) {
  const list = window._gameCoupons; if (!list) return null;
  const c = list.find(x => String(x.code).toUpperCase() === code); if (!c) return false;
  if (!c.active) return false; if (c.expires_at && new Date(c.expires_at) < Date.now()) return false; if (c.max_uses && (c.used_count || 0) >= c.max_uses) return false; return true;
}
function checkPrizeCoupons() {
  document.querySelectorAll('#prizesTbody .prize-row').forEach(r => { r.querySelector('.pv').disabled = r.querySelector('.pt').value !== 'coupon'; });
  const warn = $('prizeWarn'), qw = $('quizWarn'); if (!warn) return;
  const bad = [...document.querySelectorAll('#prizesTbody .prize-row')].filter(r => r.querySelector('.pa').checked && r.querySelector('.pt').value === 'coupon' && r.querySelector('.pv').value.trim() && couponIsLive(r.querySelector('.pv').value.trim().toUpperCase()) === false).map(r => r.querySelector('.pv').value.trim().toUpperCase());
  warn.innerHTML = bad.length ? `<div style="background:#fff4e5;border:1px solid #f0c27a;color:#8a5a00;border-radius:10px;padding:10px 12px;font-size:13px">⚠️ ${bad.map(escAdm).join(', ')} ${bad.length > 1 ? 'are' : 'is'} not a running coupon yet, so the game will skip ${bad.length > 1 ? 'those prizes' : 'that prize'}. Create or switch it on in <b>Coupons &amp; Offers</b>.</div>` : '';
  const q = ($('quizCode').value || '').trim().toUpperCase();
  qw.innerHTML = q && couponIsLive(q) === false ? `<div style="background:#fff4e5;border:1px solid #f0c27a;color:#8a5a00;border-radius:10px;padding:10px 12px;font-size:13px">⚠️ ${escAdm(q)} is not a running coupon, so the quiz won’t give a reward.</div>` : '';
}
ACT.addPrize = () => { $('prizesTbody').insertAdjacentHTML('beforeend', prizeRow({ emoji: '🎁', label: 'New prize', type: 'coupon', value: '', weight: 10, active: true })); checkPrizeCoupons(); };
ACT.rmPrize = (_, b) => { b.closest('tr').remove(); checkPrizeCoupons(); };
ACT.saveQuizCode = async (_, btn) => {
  btn.disabled = true;
  try { await saveSettings({ quiz_coupon: $('quizCode').value.trim().toUpperCase() }); showToast('Saved ✓'); } catch (e) { showToast('Error saving', 'error'); } finally { btn.disabled = false; }
};
ACT.savePrizes = async (_, btn) => {
  const rows = [...document.querySelectorAll('#prizesTbody .prize-row')].map(r => ({
    emoji: r.querySelector('.pe').value.trim() || '🎁', label: r.querySelector('.pl').value.trim() || 'Prize',
    type: r.querySelector('.pt').value, value: r.querySelector('.pt').value === 'coupon' ? r.querySelector('.pv').value.trim().toUpperCase() : '',
    weight: Math.min(100, Math.max(1, parseInt(r.querySelector('.pw').value) || 10)), active: r.querySelector('.pa').checked }));
  if (rows.length < 2) { showToast('Keep at least 2 prizes', 'error'); return; }
  const missing = rows.find(r => r.type === 'coupon' && !r.value); if (missing) { showToast(`“${missing.label}” needs a coupon code (or set it to No prize)`, 'error'); return; }
  btn.disabled = true;
  try {
    const old = await sb('game_prizes?select=id').catch(() => []);
    await sb('game_prizes', { method: 'POST', prefer: 'return=minimal', body: JSON.stringify(rows) });          // add the new list first …
    if (old.length) await sb('game_prizes?id=' + inList(old.map(o => o.id)), { method: 'DELETE', prefer: 'return=minimal' });   // … then remove the old one, so a failure never leaves the wheel empty
    showToast('Prizes saved ✓');
  } catch (e) { showToast(tableMissing(e) ? 'Run the SQL file first (game_prizes table missing)' : 'Error saving: ' + String(e.message).slice(0, 90), 'error'); }
  finally { btn.disabled = false; }
};
async function loadGameScores() {
  const el = $('gameScoresTable'); if (!el) return;
  try {
    const sc = await sb('game_scores?order=created_at.desc&limit=60');
    if (!sc.length) { el.innerHTML = '<p style="text-align:center;padding:20px;color:var(--muted)">No scores yet</p>'; return; }
    el.innerHTML = `<div class="table-wrap"><table><thead><tr><th>Player</th><th>Game</th><th>Score</th><th>Date</th></tr></thead><tbody>${sc.map(s => `<tr>
      <td><strong style="font-size:13px">${escAdm(s.player_name)}</strong><div style="font-size:11px;color:var(--muted)">${escAdm(s.player_email || 'Guest')}</div></td>
      <td>${escAdm(GAME_NAMES[s.game] || s.game)}</td><td><strong style="color:var(--amber)">${+s.score || 0}</strong></td><td style="font-size:11px;color:var(--muted)">${dtShort(s.created_at)}</td></tr>`).join('')}</tbody></table></div>`;
  } catch (e) { el.innerHTML = `<p style="color:var(--danger);padding:16px">${tableMissing(e) ? SETUP_HINT : escAdm(e.message)}</p>`; }
}
