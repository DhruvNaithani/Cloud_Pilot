import { createClient } from '@supabase/supabase-js';
import dotenv from 'dotenv';

dotenv.config();

let supabaseAdminClient = null;

/**
 * Check whether required Supabase backend credentials are present.
 */
export function isSupabaseConfigured() {
  const url = process.env.SUPABASE_URL;
  const secretKey = process.env.SUPABASE_SECRET_KEY;
  return Boolean(url && secretKey && url.trim() !== '' && secretKey.trim() !== '');
}

/**
 * Returns a singleton Supabase client configured with the backend secret key.
 * NEVER expose SUPABASE_SECRET_KEY to frontend code.
 */
export function getSupabaseAdmin() {
  if (supabaseAdminClient) {
    return supabaseAdminClient;
  }

  const supabaseUrl = process.env.SUPABASE_URL;
  const supabaseSecretKey = process.env.SUPABASE_SECRET_KEY;

  if (!supabaseUrl || !supabaseSecretKey) {
    const error = new Error(
      'Supabase is not configured. Create backend/.env from backend/.env.example and set SUPABASE_URL and SUPABASE_SECRET_KEY.'
    );
    error.statusCode = 503;
    error.code = 'SUPABASE_NOT_CONFIGURED';
    throw error;
  }

  supabaseAdminClient = createClient(supabaseUrl, supabaseSecretKey, {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
    },
  });

  return supabaseAdminClient;
}

export default getSupabaseAdmin;
