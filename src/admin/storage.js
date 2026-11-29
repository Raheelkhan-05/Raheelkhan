import { supabase } from '../lib/supabase.js'
import { PUBLIC_BUCKET } from '../lib/media.js'

/** Best-effort delete of files in the public bucket (used to avoid orphaned uploads). */
export async function removePublicFiles(paths) {
  const list = paths.filter(Boolean)
  if (!list.length) return
  await supabase.storage.from(PUBLIC_BUCKET).remove(list)
}
