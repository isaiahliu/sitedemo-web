/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_SUPABASE_URL?: string
  /** 新式 publishable key（sb_publishable_...），优先使用 */
  readonly VITE_SUPABASE_PUBLISHABLE_KEY?: string
  /** 旧式 anon key，作为兜底 */
  readonly VITE_SUPABASE_ANON_KEY?: string
}

interface ImportMeta {
  readonly env: ImportMetaEnv
}
