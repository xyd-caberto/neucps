# Digital Publications: setup, deployment and live checks

Four pieces make up the feature. Merge and apply them in this order.

| Order | What | Where |
|---|---|---|
| 1 | Database, private bucket and access rules | PR #51, `supabase/publications.sql` |
| 2 | CMS module: Digital Publications | PR #52 |
| 3 | Public archive, PDF viewer, flipbook | PR #53 |
| 4 | Approved Readers page and invitation function | this PR |

## 1. Apply the database file
Supabase, project `rieftgabdzqlackjmgiu`: SQL Editor, paste `supabase/publications.sql`, run once. It only adds tables, a private bucket and policies. Rollback is the commented block at the end of the file.

## 2. Deploy the reader invitation function
Same method as `invite-admin`:
- GitHub, Actions, "Deploy Supabase Reader Invitation Function", Run workflow (uses the existing `SUPABASE_ACCESS_TOKEN` secret), or
- `supabase functions deploy invite-reader --project-ref rieftgabdzqlackjmgiu`.

The function reads `SUPABASE_URL`, `SUPABASE_ANON_KEY` and `SUPABASE_SERVICE_ROLE_KEY` from Supabase's own environment. Never put the service-role key in website code.

## 3. Redirect URL and email
Supabase, Authentication, URL Configuration, Redirect URLs: add `https://neucps.roddneycaberto.workers.dev/publication/library`. Reader sign-in uses an email link, so the project's email sending (Brevo) must work. Sign-ups stay off: the sign-in box on the site only accepts existing accounts.

## 4. Add content
Admin, Digital Publications, Add publication. Upload the PDF, fill the details, choose Public or Restricted, set Status to Published. Restricted readers: Admin, Approved Readers (super admins only).

The archive is at `/publication/library`. Add it to the menu under Research and Publication when ready (Admin, Navigation menus).

## 5. Checks that need the real project
Run these once after applying everything. Use a private window for the "not signed in" checks. Tick each one.

**Public publication**
- [ ] Published, Public item appears in the archive without signing in and opens in both modes.
- [ ] A Draft or Archived item does not appear and its address shows "not available".
- [ ] "Allow download" off: no Download button. On: Download saves the PDF.

**Restricted publication**
- [ ] Not signed in: item is absent from the archive; its address shows "not available" with the sign-in box.
- [ ] Signed in as an admin who is not an approved reader: still cannot read it.
- [ ] Approve a test email under Approved Readers, accept the invitation: the reader can list, open and read it.
- [ ] Remove that reader: the next page load can no longer open it.
- [ ] Copy a PDF link from the browser's network tab, wait over an hour (reading links last 1 hour; download links 60 seconds), open it again: it is refused.
- [ ] Direct file address `https://<project>.supabase.co/storage/v1/object/public/cps-publications/...` does not work (the bucket is private).

**Roles**
- [ ] An Author can save drafts but cannot publish or delete a published item.
- [ ] Only a super admin sees Approved Readers.

**Existing site**
- [ ] Existing pages, bulletin, events, login and the other admin pages still work.

## 6. Known limits
- Uploads are one request with a progress bar, not resumable. The largest PDF is set by the Supabase plan's file-size limit.
- Search in the PDF viewer lists matching pages; it does not highlight words.
- "Allow download" hides the button. A browser must receive the PDF to show it, so it cannot stop a determined reader from saving it.
- page-flip (the flipbook library) has had no release since 2022. If it ever breaks, the PDF viewer mode still works.
- Scanned PDFs show normally but have no searchable text. There is no OCR.

## 7. Possible later work
Resumable uploads for very large PDFs, word highlighting in search, a Digital Publications block for the homepage, reader self-service sign-up with approval, and download counts.
