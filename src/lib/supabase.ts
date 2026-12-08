import { createClient } from '@supabase/supabase-js'
import type { Database } from '../types/database'

const supabaseUrl = (import.meta.env.VITE_SUPABASE_URL ?? '').trim()
const supabaseKey = (
  import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY ??
  import.meta.env.VITE_SUPABASE_ANON_KEY ??
  ''
).trim()

export const isSupabaseConfigured = supabaseUrl.length > 0 && supabaseKey.length > 0

/**
 * 浏览器里只允许使用 publishable / anon key：
 * 它只代表“匿名身份”，真正的权限判断发生在数据库的 RLS 策略里。
 * service_role key 拥有 Bypass RLS 能力，绝不能出现在前端产物中。
 */
export const supabase = createClient<Database>(
  supabaseUrl || 'http://127.0.0.1:54321',
  supabaseKey || 'missing-anon-key',
  {
    auth: {
      persistSession: true,
      autoRefreshToken: true,
      detectSessionInUrl: true,
    },
    global: {
      headers: { 'x-application-name': 'sitedemo-web' },
    },
  },
)
