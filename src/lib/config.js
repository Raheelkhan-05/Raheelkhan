export const SUPABASE_URL = (import.meta.env.VITE_SUPABASE_URL || '').replace(/\/+$/, '')
export const ANON_KEY = import.meta.env.VITE_SUPABASE_ANON_KEY || ''
export const isConfigured = Boolean(SUPABASE_URL && ANON_KEY)
