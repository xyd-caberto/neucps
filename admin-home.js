(() => {
  'use strict';
  const db = window.cpsSupabase;
  const $ = id => document.getElementById(id);
  const loginPanel = $('loginPanel');
  const dashboardPanel = $('dashboardPanel');
  const showLogin = () => { loginPanel.hidden = false; dashboardPanel.hidden = true; };
  const showDashboard = async user => {
    loginPanel.hidden = true;
    dashboardPanel.hidden = false;
    $('signedInAs').textContent = 'Signed in as ' + user.email;
    const { data, error } = await db.from('posts').select('status');
    if (error) return;
    const posts = data || [];
    $('totalCount').textContent = posts.length;
    $('publishedCount').textContent = posts.filter(p => p.status === 'published').length;
    $('draftCount').textContent = posts.filter(p => p.status === 'draft').length;
    $('archivedCount').textContent = posts.filter(p => p.status === 'archived').length;
  };
  async function checkAccess() {
    if (!db) { $('loginMessage').textContent = 'Unable to connect to Supabase. Please refresh the page.'; return; }
    const { data: { user } } = await db.auth.getUser();
    if (!user) return showLogin();
    const { data: admin, error } = await db.from('admin_users').select('user_id').eq('user_id', user.id).maybeSingle();
    if (error || !admin) {
      await db.auth.signOut();
      showLogin();
      $('loginMessage').textContent = 'This account is not authorized to access the administrator dashboard.';
      return;
    }
    await showDashboard(user);
  }
  $('loginForm').addEventListener('submit', async event => {
    event.preventDefault();
    $('loginMessage').textContent = 'Signing in…';
    const { error } = await db.auth.signInWithPassword({ email: $('loginEmail').value.trim(), password: $('loginPassword').value });
    if (error) { $('loginMessage').textContent = error.message; return; }
    await checkAccess();
  });
  $('signOutBtn').addEventListener('click', async () => { await db.auth.signOut(); showLogin(); });
  db?.auth.onAuthStateChange(() => { setTimeout(checkAccess, 0); });
  checkAccess();
})();