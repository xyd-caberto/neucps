# PDF reader and DOI

Every uploaded PDF on the website can be read online. Visitors see two actions next to the document's details:

- **Read Online** (primary) opens the shared reader over the current page, with no download first.
- **Download PDF** (secondary) saves the original file.

## Where it applies

It applies automatically to any PDF attached to existing content. Nothing needs configuring per document and nothing is uploaded twice.

| Content | CMS field |
|---|---|
| Journal volume | Full volume (PDF) |
| Journal article | Article (PDF) |
| Book | Book file (PDF) |
| Insight, Research, Feature | Document (PDF) |
| Editorial policy | Downloadable documents |
| Program | Related resources |

A file that is not a PDF keeps a single Open button. A document with no file shows "not yet uploaded".

## The reader

One implementation, `js/reader.js`, opened by `js/pdf-viewer.js`. It has a scrolling viewer and a flipbook, zoom, page jump, search (lists the pages containing the words), full screen and keyboard keys. Closing it releases the PDF. Missing, damaged and password-protected PDFs show a plain message.

## Admin

- Upload, replace and clear PDFs in the same field as before. The **Preview PDF** button opens the same reader.
- **DOI (Optional)** is on volumes, volume articles, books, Insights, Research and Features. It is not on videos, and public video pages never show one.
  - It accepts `10.1234/abc`, `doi:10.1234/abc` or `https://doi.org/10.1234/abc`, and saves `10.1234/abc`.
  - It can be left empty, edited or removed. An invalid value blocks publishing with a clear message.
  - A DOI is never generated.
- On the public page a DOI appears with the document's details as a link to `https://doi.org/...` in a new tab. With no DOI, the label is not shown.

## Digital Publications was folded in

The separate archive, its admin page and the Approved Readers page were removed. `/publication/library` and everything under it now redirects to `/publication`.

Nothing was deleted from Supabase. These stay as they are, unused, so no data is lost:

- the `publications` and `publication_readers` tables and the private `cps-publications` bucket (`supabase/publications.sql`);
- the `invite-reader` Edge Function and its deploy workflow.

If you want to remove them, `supabase/publications-cleanup.sql` lists what exists, how to check it, and the commented-out removal steps. Read it and run it yourself. The website does not need it.

## Known limits

- Access is public for every PDF on the website, because the files are in the public bucket. Restricted or approved-reader PDFs would need a new migration and private storage.
- The Download PDF button cannot stop someone saving a file they can already read.
- Search lists matching pages and does not highlight words.
