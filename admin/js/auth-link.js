/* Invitation and password-reset links arrive with details after the # in the address.
   Supabase reads and erases them, so they are noted here first. Classic script:
   it must run before js/supabase-client.js. */
(() => {
  const p = new URLSearchParams(location.hash.slice(1));
  const type = p.get('type');
  let userId = '';
  try { userId = JSON.parse(atob(p.get('access_token').split('.')[1].replace(/-/g, '+').replace(/_/g, '/'))).sub || ''; } catch { /* no token */ }
  if (p.get('error') || p.get('error_code')) window.cpsAuthLink = { failed: true };
  else if (p.get('access_token') && (type === 'invite' || type === 'recovery')) window.cpsAuthLink = { type, userId };
})();
