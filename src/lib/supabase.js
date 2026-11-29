import { createClient } from '@supabase/supabase-js'
import { ANON_KEY, SUPABASE_URL, isConfigured } from './config.js'

export { isConfigured, SUPABASE_URL }

// Only the admin area imports this file; the public site reads through a plain
// fetch (see usePortfolio.js) so visitors don't download the Supabase client.
//
// The anon / publishable key is meant to be public. What it can do is decided
// by the row-level-security rules in supabase/schema.sql, not by hiding it.
export const supabase = isConfigured
  ? createClient(SUPABASE_URL, ANON_KEY, {
      auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: false },
    })
  : null
