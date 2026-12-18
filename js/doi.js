/* DOI helpers shared by the admin forms and the public pages. A DOI is never generated:
   it is only cleaned up and checked. Stored form: "10.1234/abcd" (no address prefix). */
export function normalizeDoi(input) {
  let v = String(input ?? '').trim();
  if (!v) return '';
  v = v.replace(/^(?:https?:\/\/)?(?:dx\.)?doi\.org\//i, '').replace(/^doi:\s*/i, '').trim();
  try { v = decodeURIComponent(v); } catch { /* keep as typed */ }
  return /^10\.\d{4,9}\/\S+$/.test(v) ? v : null; // null = not a valid DOI
}
export const doiUrl = (doi) => { const d = normalizeDoi(doi); return d ? `https://doi.org/${d.split('/').map(encodeURIComponent).join('/')}` : ''; };
