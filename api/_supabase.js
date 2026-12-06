/**
 * Read-only access to Supabase's REST API for the crawler-facing functions.
 * Uses the public anon key, so row-level security applies exactly as it does
 * for a signed-out visitor: only approved papers are ever returned.
 * (Files starting with "_" are not exposed as routes by Vercel.)
 */
const URL_ = process.env.VITE_SUPABASE_URL;
const KEY = process.env.VITE_SUPABASE_ANON_KEY;

export const PAPER_FIELDS = 'id,title,year,semester,exam_type,image_url,uploaded_at,reviewed_at,subject_id,status,subjects(name),teachers(name)';

export const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** GET /rest/v1/<path>. Throws on a missing config or a non-2xx answer. */
export async function rest(path, { timeoutMs = 4000 } = {}) {
  if (!URL_ || !KEY) throw new Error('Supabase env vars are not set');
  const res = await fetch(`${URL_}/rest/v1/${path}`, {
    headers: { apikey: KEY, Authorization: `Bearer ${KEY}`, Accept: 'application/json' },
    signal: AbortSignal.timeout(timeoutMs),
  });
  if (!res.ok) throw new Error(`Supabase ${res.status} for ${path.split('?')[0]}`);
  return res.json();
}
