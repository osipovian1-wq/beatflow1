import 'server-only';
import { createClient } from '@supabase/supabase-js';

/** Secret-key клиент: обходит RLS. Только для серверного кода, после проверки пользователя. */
let cached: ReturnType<typeof createClient> | null = null;
export function supabaseAdmin() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const secretKey = process.env.SUPABASE_SECRET_KEY;
  if (!url || !secretKey) throw new Error('Supabase Admin не настроен: задайте NEXT_PUBLIC_SUPABASE_URL и SUPABASE_SECRET_KEY.');
  if (!cached) {
    cached = createClient(url, secretKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
  }
  return cached;
}
