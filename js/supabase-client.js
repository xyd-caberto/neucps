/* Public browser client. Security is enforced by Supabase Auth + RLS. */
(() => {
  const SUPABASE_URL = 'https://rieftgabdzqlackjmgiu.supabase.co';
  const SUPABASE_PUBLISHABLE_KEY = 'sb_publishable_E5PyC7lg9Cto3Huw8NTvIQ_ghaoY14B';

  if (!window.supabase?.createClient) {
    console.error('Supabase JS library did not load.');
    return;
  }

  window.cpsSupabase = window.supabase.createClient(
    SUPABASE_URL,
    SUPABASE_PUBLISHABLE_KEY
  );
})();
