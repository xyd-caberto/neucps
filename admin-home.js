(() => {
  'use strict';
  const db = window.cpsSupabase;
  const $ = id => document.getElementById(id);
  const loginPanel = $('loginPanel');
  const dashboardPanel = $('dashboardPanel');
  const loginForm = $('loginForm');
  const submitButton = loginForm.querySelector('button[type="submit"]');
  const signOut = async () => { try { const { error } = await db.auth.signOut(); if (error) throw error; showLogin(); $('loginPassword').value = ''; } catch (error) { $('loginMessage').textContent = error.message || 'Could not sign out.'; } };
  $('adminHeaderSignOut')?.addEventListener('click', signOut);

  const showLogin = () => {
    loginPanel.hidden = false;
    dashboardPanel.hidden = true;
  };

  const showDashboard = async user => {
    loginPanel.hidden = true;
    dashboardPanel.hidden = false;
    $('signedInAs').textContent = 'Signed in as ' + user.email;

    const { data, error } = await db.from('posts').select('status');
    if (error) {
      console.error('Could not load dashboard statistics:', error);
      return;
    }
    const posts = data || [];
    $('totalCount').textContent = posts.length;
    $('publishedCount').textContent = posts.filter(post => post.status === 'published').length;
    $('draftCount').textContent = posts.filter(post => post.status === 'draft').length;
    $('archivedCount').textContent = posts.filter(post => post.status === 'archived').length;
  };

  async function checkAccess() {
    if (!db) throw new Error('Supabase did not load. Refresh the page and try again.');

    const { data: { user }, error: userError } = await db.auth.getUser();
    if (userError) throw userError;
    if (!user) {
      showLogin();
      return false;
    }

    const { data: admin, error: adminError } = await db
      .from('admin_users')
      .select('user_id')
      .eq('user_id', user.id)
      .maybeSingle();

    if (adminError) throw new Error('Could not verify administrator access: ' + adminError.message);
    if (!admin) {
      await db.auth.signOut();
      showLogin();
      $('loginMessage').textContent = 'This account is not authorized as a website administrator.';
      return false;
    }

    await showDashboard(user);
    $('loginMessage').textContent = '';
    return true;
  }

  loginForm.addEventListener('submit', async event => {
    event.preventDefault();
    if (!db) {
      $('loginMessage').textContent = 'Supabase did not load. Refresh the page and try again.';
      return;
    }

    submitButton.disabled = true;
    submitButton.textContent = 'Signing in…';
    $('loginMessage').textContent = '';

    try {
      const authResult = await Promise.race([db.auth.signInWithPassword({
        email: $('loginEmail').value.trim(),
        password: $('loginPassword').value
      }), new Promise((_, reject) => setTimeout(() => reject(new Error('Sign-in is taking too long. Check your connection and try again.')), 15000))]);
      if (authResult.error) throw authResult.error;
      await checkAccess();
    } catch (error) {
      console.error('Administrator sign-in failed:', error);
      showLogin();
      $('loginMessage').textContent = error.message || 'Sign-in failed. Please try again.';
    } finally {
      submitButton.disabled = false;
      submitButton.textContent = 'Sign in';
    }
  });

  $('signOutBtn')?.addEventListener('click', signOut);

  if (!db) {
    $('loginMessage').textContent = 'Unable to connect to Supabase. Check your connection and refresh the page.';
    return;
  }

  checkAccess().catch(error => {
    console.error('Administrator access check failed:', error);
    showLogin();
    $('loginMessage').textContent = error.message || 'Could not verify administrator access. Please try again.';
  });
})();