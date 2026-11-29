// Supabase Edge Function "invite-admin": emails an invitation and gives the new account a role.
// It runs on Supabase, which supplies the secret key. That key never reaches the website.
// Who may invite is decided by the database (cms-roles.sql and admin-invites.sql): every
// database call that matters is made with the caller's own sign-in token.
import { createClient } from 'npm:@supabase/supabase-js@2';

const env = (name: string) => Deno.env.get(name) || '';
// New projects provide the keys as a JSON list; older ones as single values.
const key = (list: string, legacy: string) => {
  try { const found = JSON.parse(env(list) || '{}').default; if (found) return found; } catch { /* fall back */ }
  return env(legacy);
};
const SITE_URL = (env('SITE_URL') || 'https://neucps.roddneycaberto.workers.dev').replace(/\/+$/, '');
const CORS = {
  'Access-Control-Allow-Origin': SITE_URL,
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Vary': 'Origin',
};
const reply = (status: number, body: Record<string, unknown>) =>
  new Response(JSON.stringify(body), { status, headers: { ...CORS, 'Content-Type': 'application/json' } });
const fail = (status: number, message: string) => reply(status, { error: message });

function mailProblem(error: { code?: string; message?: string; status?: number }) {
  const text = `${error.code || ''} ${error.message || ''}`.toLowerCase();
  if (error.status === 429 || text.includes('rate limit')) return fail(429, 'Too many emails were sent recently. Wait a while, then try again.');
  if (text.includes('not_authorized') || text.includes('not authorized')) return fail(502, 'Supabase will not email this address yet. Set up your own email service (custom SMTP) in Supabase → Authentication.');
  console.error('Invitation failed:', error.code, error.message);
  return fail(502, 'The invitation email could not be sent. Check the email settings in Supabase → Authentication, and the logs.');
}

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  if (req.method !== 'POST') return fail(405, 'Use POST.');
  const authorization = req.headers.get('Authorization') || '';
  if (!authorization.startsWith('Bearer ')) return fail(401, 'Sign in first.');

  let input: { email?: unknown; role?: unknown };
  try { input = await req.json(); } catch { return fail(400, 'The request was not understood.'); }
  const email = String(input?.email ?? '').trim().toLowerCase();
  const role = String(input?.role ?? '');
  if (email.length > 254 || !/^[^\s@<>,;]+@[^\s@<>,;]+\.[^\s@<>,;]+$/.test(email)) return fail(400, 'Enter a valid email address.');
  if (role !== 'editor' && role !== 'author') return fail(400, 'Invite people as Editor or Author.');

  const options = { auth: { persistSession: false, autoRefreshToken: false } };
  const asCaller = createClient(env('SUPABASE_URL'), key('SUPABASE_PUBLISHABLE_KEYS', 'SUPABASE_ANON_KEY'), { ...options, global: { headers: { Authorization: authorization } } });

  // This refuses anyone who is not a super admin, before any email is sent.
  const state = await asCaller.rpc('cps_invite_state', { p_email: email });
  if (state.error) {
    if (state.error.code === '42501') return fail(403, 'Only a super admin can invite people.');
    if (state.error.code === 'PGRST202' || state.error.code === '42883') return fail(500, 'Run supabase/admin-invites.sql in the website project first.');
    console.error('Check failed:', state.error.code, state.error.message);
    return fail(401, 'Your sign-in could not be checked. Sign out, sign in again and retry.');
  }
  if (state.data !== 'new' && state.data !== 'pending') return fail(409, 'That email already has a sign-in account. Use “Give access to an existing account” instead, after checking the account is really theirs.');

  const asServer = createClient(env('SUPABASE_URL'), key('SUPABASE_SECRET_KEYS', 'SUPABASE_SERVICE_ROLE_KEY'), options);
  // The link address is fixed here, so a request cannot send people anywhere else.
  const sent = await asServer.auth.admin.inviteUserByEmail(email, { redirectTo: `${SITE_URL}/admin/` });
  if (sent.error || !sent.data?.user) return mailProblem(sent.error || {});

  const saved = await asCaller.rpc('cps_set_invited_admin', { p_user: sent.data.user.id, p_role: role });
  if (saved.error) {
    console.error('Role not saved:', saved.error.code, saved.error.message);
    // Remove an account made by this request, so nothing is left half done.
    if (state.data === 'new') await asServer.auth.admin.deleteUser(sent.data.user.id);
    return fail(500, `The role could not be saved, so the invitation will not work: ${saved.error.message}`);
  }
  return reply(200, { ok: true, resent: state.data === 'pending' });
});
