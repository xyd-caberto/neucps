(() => {
  'use strict';
  const client = window.cpsSupabase;
  const $ = (id) => document.getElementById(id);
  if (!client) { $('loginMessage').textContent = 'Unable to connect to Supabase. Please refresh the page.'; return; }

  const loginPanel = $('loginPanel');
  const dashboardPanel = $('dashboardPanel');
  const message = (id, text, success = false) => { const el = $(id); el.textContent = text; el.classList.toggle('success', success); };
  const slugify = (value) => value.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  let posts = [];
  let currentImageUrl = null;

  async function requireAdmin() {
    const { data: { user } } = await client.auth.getUser();
    if (!user) return showLogin();
    const { data: admin, error } = await client.from('admin_users').select('user_id').eq('user_id', user.id).maybeSingle();
    if (error || !admin) {
      await client.auth.signOut();
      showLogin();
      message('loginMessage', 'This account is not authorized to access the administrator dashboard.');
      return;
    }
    loginPanel.hidden = true;
    dashboardPanel.hidden = false;
    $('signedInAs').textContent = 'Signed in as ' + user.email;
    await loadPosts();
  }

  function showLogin() { loginPanel.hidden = false; dashboardPanel.hidden = true; }

  $('loginForm').addEventListener('submit', async (event) => {
    event.preventDefault();
    message('loginMessage', 'Signing in…');
    const { error } = await client.auth.signInWithPassword({ email: $('loginEmail').value.trim(), password: $('loginPassword').value });
    if (error) return message('loginMessage', error.message);
    await requireAdmin();
  });

  const signOut = async () => { const { error } = await client.auth.signOut(); if (error) { message('loginMessage', error.message); return; } showLogin(); $('loginPassword').value = ''; };
  $('signOutBtn')?.addEventListener('click', signOut);
  $('adminHeaderSignOut')?.addEventListener('click', signOut);
  $('refreshBtn').addEventListener('click', loadPosts);
  ['postSearch', 'categoryFilter', 'statusFilter'].forEach(id => $(id).addEventListener(id === 'postSearch' ? 'input' : 'change', renderPosts));
  $('clearFiltersBtn').addEventListener('click', () => { $('postSearch').value = ''; $('categoryFilter').value = 'all'; $('statusFilter').value = 'all'; renderPosts(); });
  $('resetFormBtn').addEventListener('click', resetForm);
  $('postTitle').addEventListener('input', () => { if (!$('postId').value) $('postSlug').value = slugify($('postTitle').value); });
  $('postImage').addEventListener('change', () => {
    const file = $('postImage').files[0];
    const host = $('imagePreview');
    host.replaceChildren();
    host.hidden = !file;
    if (file) { const img = document.createElement('img'); img.alt = 'Selected cover preview'; img.src = URL.createObjectURL(file); host.append(img); }
  });

  async function loadPosts() {
    $('postsList').textContent = 'Loading content…';
    const { data, error } = await client.from('posts').select('*').order('created_at', { ascending: false });
    if (error) { $('postsList').textContent = error.message; return; }
    posts = data || [];
    $('totalCount').textContent = posts.length;
    $('publishedCount').textContent = posts.filter(p => p.status === 'published').length;
    $('draftCount').textContent = posts.filter(p => p.status === 'draft').length;
    $('archivedCount').textContent = posts.filter(p => p.status === 'archived').length;
    renderPosts();
  }

  function renderPosts() {
    const host = $('postsList');
    host.replaceChildren();
    const query = $('postSearch').value.trim().toLowerCase();
    const category = $('categoryFilter').value;
    const statusFilter = $('statusFilter').value;
    const visible = posts.filter(post => {
      const matchesText = !query || [post.title, post.excerpt, post.slug, post.content].some(value => (value || '').toLowerCase().includes(query));
      return matchesText && (category === 'all' || post.category === category) && (statusFilter === 'all' || post.status === statusFilter);
    });
    $('postResults').textContent = 'Showing ' + visible.length + ' of ' + posts.length + ' posts';
    if (!visible.length) {
      host.textContent = posts.length ? 'No posts match these filters.' : 'No content yet. Create your first news article or announcement above.';
      return;
    }
    visible.forEach(post => {
      const item = document.createElement('article'); item.className = 'admin-post';
      const info = document.createElement('div'); info.className = 'admin-post-info';
      const title = document.createElement('h3'); title.textContent = post.title;
      const meta = document.createElement('p');
      const date = post.updated_at || post.created_at;
      meta.textContent = (post.category === 'news' ? 'News' : 'Announcement') + ' · Updated ' + new Date(date).toLocaleDateString();
      const status = document.createElement('span'); status.className = 'status-pill status-' + post.status; status.textContent = post.status;
      info.append(title, meta, status);
      const actions = document.createElement('div'); actions.className = 'admin-post-actions';
      const edit = document.createElement('button'); edit.type = 'button'; edit.textContent = 'Edit'; edit.addEventListener('click', () => editPost(post));
      const stateAction = document.createElement('button'); stateAction.type = 'button';
      if (post.status === 'published') { stateAction.textContent = 'Move to draft'; stateAction.addEventListener('click', () => changeStatus(post, 'draft')); }
      else { stateAction.textContent = post.status === 'archived' ? 'Restore draft' : 'Publish'; stateAction.addEventListener('click', () => changeStatus(post, post.status === 'archived' ? 'draft' : 'published')); }
      actions.append(edit, stateAction);
      if (post.status !== 'archived') {
        const archive = document.createElement('button'); archive.type = 'button'; archive.textContent = 'Archive'; archive.addEventListener('click', () => changeStatus(post, 'archived')); actions.append(archive);
      }
      const remove = document.createElement('button'); remove.type = 'button'; remove.className = 'danger'; remove.textContent = 'Delete'; remove.addEventListener('click', () => deletePost(post));
      actions.append(remove); item.append(info, actions); host.append(item);
    });
  }

  async function changeStatus(post, status) {
    const label = status === 'published' ? 'publish' : status === 'archived' ? 'archive' : 'move to drafts';
    if (status === 'archived' && !window.confirm('Archive "' + post.title + '"? It will no longer appear publicly.')) return;
    const now = new Date().toISOString();
    const publishedAt = status === 'published' ? (post.published_at || now) : null;
    const { error } = await client.from('posts').update({ status, published_at: publishedAt, updated_at: now }).eq('id', post.id);
    if (error) { window.alert('Could not ' + label + ': ' + error.message); return; }
    await loadPosts();
  }

  function editPost(post) {
    $('postId').value = post.id; $('postCategory').value = post.category; $('postStatus').value = post.status;
    $('postTitle').value = post.title; $('postSlug').value = post.slug; $('postExcerpt').value = post.excerpt || '';
    $('postContent').value = post.content || ''; currentImageUrl = post.cover_image;
    $('editorTitle').textContent = 'Edit content';
    $('postForm').scrollIntoView({ behavior: 'smooth', block: 'start' });
    const preview = $('imagePreview'); preview.replaceChildren(); preview.hidden = !currentImageUrl;
    if (currentImageUrl) { const img = document.createElement('img'); img.src = currentImageUrl; img.alt = 'Current cover image'; preview.append(img); }
  }

  function resetForm() {
    $('postForm').reset(); $('postId').value = ''; currentImageUrl = null; $('editorTitle').textContent = 'New content';
    $('imagePreview').replaceChildren(); $('imagePreview').hidden = true; message('editorMessage', '');
  }

  $('postForm').addEventListener('submit', async (event) => {
    event.preventDefault();
    const { data: { user } } = await client.auth.getUser();
    const title = $('postTitle').value.trim();
    const slug = slugify($('postSlug').value.trim());
    if (!title || !slug) return message('editorMessage', 'Please provide a title and URL slug.');
    const file = $('postImage').files[0];
    if (file && (!/^image\/(png|jpeg|webp)$/.test(file.type) || file.size > 5 * 1024 * 1024)) return message('editorMessage', 'Choose a JPG, PNG, or WebP image up to 5 MB.');
    message('editorMessage', 'Saving…');
    let cover = currentImageUrl;
    if (file) {
      const ext = file.name.split('.').pop().toLowerCase();
      const path = user.id + '/' + crypto.randomUUID() + '.' + ext;
      const { error: uploadError } = await client.storage.from('cps-post-images').upload(path, file, { upsert: false, contentType: file.type });
      if (uploadError) return message('editorMessage', 'Image upload failed: ' + uploadError.message);
      cover = client.storage.from('cps-post-images').getPublicUrl(path).data.publicUrl;
    }
    const status = $('postStatus').value;
    const existing = posts.find(post => post.id === $('postId').value);
    const now = new Date().toISOString();
    const record = {
      title, slug, category: $('postCategory').value, excerpt: $('postExcerpt').value.trim(),
      content: $('postContent').value, cover_image: cover, status, updated_at: now,
      published_at: status === 'published' ? (existing?.published_at || now) : null
    };
    let result;
    if ($('postId').value) result = await client.from('posts').update(record).eq('id', $('postId').value);
    else result = await client.from('posts').insert({ ...record, author_id: user.id });
    if (result.error) {
      const detail = result.error.code === '23505' ? 'That URL slug is already in use. Please choose a different slug.' : result.error.message;
      return message('editorMessage', detail);
    }
    message('editorMessage', 'Content saved successfully.', true);
    resetForm(); await loadPosts();
  });

  async function deletePost(post) {
    if (!window.confirm('Permanently delete "' + post.title + '"?')) return;
    const { error } = await client.from('posts').delete().eq('id', post.id);
    if (error) { window.alert(error.message); return; }
    await loadPosts();
  }

  client.auth.onAuthStateChange(() => { setTimeout(requireAdmin, 0); });
  requireAdmin();
})();
