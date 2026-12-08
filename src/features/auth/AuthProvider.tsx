import { useCallback, useEffect, useMemo, useState } from 'react'
import type { ReactNode } from 'react'
import type { Session } from '@supabase/supabase-js'
import { supabase } from '../../lib/supabase'
import { AuthContext } from './auth-context'
import type { AuthContextValue } from './auth-context'

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    let cancelled = false

    // 1) 恢复已持久化的会话（localStorage 里的 refresh token）
    void supabase.auth.getSession().then(({ data, error }) => {
      if (cancelled) return
      if (error) console.error('[auth] getSession failed', error)
      setSession(data.session ?? null)
      setLoading(false)
    })

    // 2) 订阅后续变化：登录、登出、token 刷新、其它标签页登录
    //    注意：回调里不要 await supabase 调用，否则会和 SDK 的锁互相等待。
    const { data } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      setSession(nextSession)
      setLoading(false)
    })

    return () => {
      cancelled = true
      data.subscription.unsubscribe()
    }
  }, [])

  const signOut = useCallback(async () => {
    const { error } = await supabase.auth.signOut()
    if (error) console.error('[auth] signOut failed', error)
  }, [])

  const value = useMemo<AuthContextValue>(
    () => ({ session, user: session?.user ?? null, loading, signOut }),
    [session, loading, signOut],
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}
