import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

// Approves a person to open restricted Digital Publications. Only a super admin may call it.
// Reader accounts are ordinary Supabase Auth users; they are NOT dashboard users.
const corsHeaders = {
  "Access-Control-Allow-Origin": "https://neucps.roddneycaberto.workers.dev",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

const respond = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, "Content-Type": "application/json" } });

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return respond({ error: "Method not allowed." }, 405);

  try {
    const token = (req.headers.get("Authorization") || "").replace(/^Bearer\s+/i, "");
    if (!token) return respond({ error: "Please sign in again." }, 401);

    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const anonKey = Deno.env.get("SUPABASE_ANON_KEY")!;
    const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const callerClient = createClient(supabaseUrl, anonKey, {
      global: { headers: { Authorization: `Bearer ${token}` } },
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const adminClient = createClient(supabaseUrl, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } });

    const { data: { user }, error: userError } = await callerClient.auth.getUser(token);
    if (userError || !user) return respond({ error: "Your session is invalid. Please sign in again." }, 401);

    const { data: callerRole, error: roleError } = await adminClient.from("admin_users").select("role").eq("user_id", user.id).maybeSingle();
    if (roleError) throw roleError;
    if (callerRole?.role !== "super_admin") return respond({ error: "Only a super admin can approve readers." }, 403);

    const body = await req.json();
    const email = String(body?.email || "").trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return respond({ error: "Enter a valid email address." }, 400);

    const { data: already } = await adminClient.from("publication_readers").select("user_id").ilike("email", email).maybeSingle();
    if (already) return respond({ error: "That person is already an approved reader." }, 409);

    const { data: listed, error: listError } = await adminClient.auth.admin.listUsers({ page: 1, perPage: 1000 });
    if (listError) throw listError;
    const existing = listed.users.find((u) => u.email?.toLowerCase() === email);

    let userId = existing?.id;
    let message: string;
    if (existing) {
      message = `${email} already has an account and is now an approved reader. They can sign in from any restricted publication page.`;
    } else {
      const redirectTo = "https://neucps.roddneycaberto.workers.dev/publication/library";
      const { data: invited, error: inviteError } = await adminClient.auth.admin.inviteUserByEmail(email, { redirectTo });
      if (inviteError) return respond({ error: inviteError.message }, 400);
      userId = invited.user.id;
      message = `Invitation sent to ${email}. They are an approved reader once they accept it.`;
    }

    const { error: insertError } = await adminClient.from("publication_readers").insert({ user_id: userId, email, granted_by: user.id });
    if (insertError) throw insertError;
    return respond({ message });
  } catch (error) {
    console.error("invite-reader:", error);
    return respond({ error: error instanceof Error ? error.message : "Unable to approve this reader." }, 500);
  }
});
