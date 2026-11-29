import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "https://neucps.roddneycaberto.workers.dev",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

const respond = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return respond({ error: "Method not allowed." }, 405);

  try {
    const authHeader = req.headers.get("Authorization") || "";
    const token = authHeader.replace(/^Bearer\s+/i, "");
    if (!token) return respond({ error: "Please sign in again." }, 401);

    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const anonKey = Deno.env.get("SUPABASE_ANON_KEY")!;
    const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const callerClient = createClient(supabaseUrl, anonKey, {
      global: { headers: { Authorization: `Bearer ${token}` } },
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const adminClient = createClient(supabaseUrl, serviceKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });

    const { data: { user }, error: userError } = await callerClient.auth.getUser(token);
    if (userError || !user) return respond({ error: "Your session is invalid. Please sign in again." }, 401);

    const { data: callerRole, error: roleError } = await adminClient
      .from("admin_users").select("role").eq("user_id", user.id).maybeSingle();
    if (roleError) throw roleError;
    if (callerRole?.role !== "super_admin") {
      return respond({ error: "Only a super admin can invite dashboard users." }, 403);
    }

    const body = await req.json();
    const email = String(body?.email || "").trim().toLowerCase();
    const role = String(body?.role || "");
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return respond({ error: "Enter a valid email address." }, 400);
    }
    if (!["author", "editor", "super_admin"].includes(role)) {
      return respond({ error: "Choose a valid dashboard role." }, 400);
    }

    const { data: existingAdmin, error: existingError } = await adminClient
      .from("admin_users").select("user_id").ilike("email", email).maybeSingle();
    if (existingError) throw existingError;
    if (existingAdmin) return respond({ error: "That email already has dashboard access. Change their role in Users and Roles." }, 409);

    // Replace only an unconfirmed account that Supabase identifies as invited.
    // Confirmed users and ordinary unconfirmed sign-ups are never deleted.
    const { data: listed, error: listError } = await adminClient.auth.admin.listUsers({ page: 1, perPage: 1000 });
    if (listError) throw listError;
    const priorInvite = listed.users.find((candidate) => candidate.email?.toLowerCase() === email);
    if (priorInvite?.email_confirmed_at) {
      return respond({ error: "That email already belongs to a confirmed account. Use the existing role controls if it is already an administrator." }, 409);
    }
    if (priorInvite && !priorInvite.invited_at) {
      return respond({ error: "An unconfirmed account already exists for this email, but it was not created by an invitation. Resolve that account before inviting it." }, 409);
    }

    const { error: pendingError } = await adminClient
      .from("cps_pending_admin_invites")
      .upsert({ email, role, invited_by: user.id, created_at: new Date().toISOString() }, { onConflict: "email" });
    if (pendingError) throw pendingError;

    // Supabase has no invite-resend endpoint. Replace the unconfirmed invitation
    // identity to issue a fresh one-time link; this account has not gained access.
    if (priorInvite) {
      const { error: deleteError } = await adminClient.auth.admin.deleteUser(priorInvite.id);
      if (deleteError) {
        await adminClient.from("cps_pending_admin_invites").delete().eq("email", email);
        throw deleteError;
      }
    }

    const redirectTo = "https://neucps.roddneycaberto.workers.dev/admin/";
    const { error: inviteError } = await adminClient.auth.admin.inviteUserByEmail(email, { redirectTo });
    if (inviteError) {
      await adminClient.from("cps_pending_admin_invites").delete().eq("email", email);
      return respond({ error: inviteError.message }, 400);
    }

    return respond({ message: `Invitation sent to ${email}. Their ${role.replace("_", " ")} role will be applied automatically.` });
  } catch (error) {
    console.error("invite-admin:", error);
    return respond({ error: error instanceof Error ? error.message : "Unable to send invitation." }, 500);
  }
});
