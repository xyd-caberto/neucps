# NEU CPS admin invitations — one-time setup

This enables the existing **Users and Roles → Send invitation** form. Admins do not need to open Supabase for each invitation. Supabase Auth sends the email through the project's configured SMTP provider (Brevo).

## 1. Apply the database migration

In the Supabase project used by NEU CPS, run `supabase/admin-invitations.sql` once in the SQL Editor. This creates a private pending-invitation table and a trigger that assigns the selected role only after the invited Auth user confirms their email. The table is inaccessible to browser users.

## 2. Deploy the Edge Function

Deploy `supabase/functions/invite-admin/index.ts` as a function named `invite-admin` using the Supabase CLI:

```sh
supabase functions deploy invite-admin --project-ref rieftgabdzqlackjmgiu
```

Use the actual project ref with no spaces: `rieftgabdzqlackjmgiu`.

The function uses the Supabase function environment variables `SUPABASE_URL`, `SUPABASE_ANON_KEY`, and `SUPABASE_SERVICE_ROLE_KEY`. Do not put a service-role/secret key in website JavaScript or commit it to the repository.

## 3. Allow the admin redirect URL

In Supabase **Authentication → URL Configuration → Redirect URLs**, add this exact URL:

`https://neucps.roddneycaberto.workers.dev/admin/`

The invitation returns to the existing admin sign-in page after the recipient accepts it. The redirect must be allowlisted or Supabase may fall back to the project Site URL.

## 4. Check the Supabase Invite user email template

In **Authentication → Email Templates → Invite user**, retain the Supabase confirmation URL variable:

`{{ .ConfirmationURL }}`

Do not replace it with a hard-coded link. Brevo is already the SMTP delivery provider; the Edge Function calls Supabase Auth, which sends through that configured provider.

## 5. Brevo link tracking

For Supabase authentication emails, turn off click tracking/link rewriting in Brevo. Security scanners and rewritten tracking links can consume or invalidate one-time authentication links before the recipient opens them.

## Notes

- Only a signed-in **super_admin** can call the function; the server checks the caller's database role.
- The selected role is assigned by a database trigger when Supabase creates the invited Auth user. Browser-supplied role metadata is not trusted.
- Supabase invitation links expire according to the project's **Email OTP Expiration** setting (default: one hour). If an invite expires, a fresh invitation is required. If the previous invite expired, using Send invitation again safely replaces only an unconfirmed Auth user that Supabase marks as invited, then sends a fresh link. Confirmed users and ordinary unconfirmed sign-ups are not deleted.
- Existing accounts should continue to be managed with the role controls in Users and Roles.
