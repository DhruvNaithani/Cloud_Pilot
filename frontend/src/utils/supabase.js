import { createClient } from '@supabase/supabase-js';

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL;
const supabasePublishableKey = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY;

export const isSupabaseFrontendConfigured = Boolean(
  supabaseUrl &&
    supabasePublishableKey &&
    supabaseUrl.trim() !== '' &&
    supabasePublishableKey.trim() !== ''
);

// Only initialize when valid environment variables are supplied by the user
export const supabase = isSupabaseFrontendConfigured
  ? createClient(supabaseUrl, supabasePublishableKey, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true,
      },
    })
  : null;
