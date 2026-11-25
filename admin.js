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

  $('signOutBtn').addEventListener('click', async () => { await client.auth.signOut(); showLogin(); });
  $('refreshBtn').addEventListener('click', loadPosts);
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
    renderPosts();
  }

  function renderPosts() {
    const host = $('postsList');
    host.replaceChildren();
    if (!posts.length) { host.textContent = 'No content yet. Create your first news article or announcement above.'; return; }
    posts.forEach(post => {
      const item = document.createElement('article'); item.className = 'admin-post';
      const info = document.createElement('div');
      const title = document.createElement('h3'); title.textContent = post.title;
      const meta = document.createElement('p'); meta.textContent = post.category + ' · ' + new Date(post.created_at).toLocaleDateString();
      const status = document.createElement('span'); status.className = 'status-pill'; status.textContent = post.status;
      info.append(title, meta, status);
      const actions = document.createElement('div'); actions.className = 'admin-post-actions';
      const edit = document.createElement('button'); edit.type = 'button'; edit.textContent = 'Edit'; edit.addEventListener('click', () => editPost(post));
      const remove = document.createElement('button'); remove.type = 'button'; remove.className = 'danger'; remove.textContent = 'Delete'; remove.addEventListener('click', () => deletePost(post));
      actions.append(edit, remove); item.append(info, actions); host.append(item);
    });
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
    const record = {
      title, slug, category: $('postCategory').value, excerpt: $('postExcerpt').value.trim(),
      content: $('postContent').value, cover_image: cover, status,
      published_at: status === 'published' ? new Date().toISOString() : null
    };
    let result;
    if ($('postId').value) result = await client.from('posts').update(record).eq('id', $('postId').value);
    else result = await client.from('posts').insert({ ...record, author_id: user.id });
    if (result.error) return message('editorMessage', result.error.message);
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
