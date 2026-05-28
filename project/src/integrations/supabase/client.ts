// Central Supabase client used by integration points (Edge Functions, etc.)
// Re-export the app's main Supabase instance so session/auth is preserved.
export { supabase } from '../../lib/supabase';

