/** 把 PostgREST / GoTrue 的原始错误翻译成可读文案。 */
const MESSAGES: Array<[RegExp, string]> = [
  [/invalid login credentials/i, 'Wrong email or password.'],
  [/email not confirmed/i, 'Please confirm your email address before signing in.'],
  [/user already registered/i, 'This email is already registered. Try signing in instead.'],
  [/password should be at least/i, 'Password must be at least 6 characters.'],
  [/row-level security/i, 'You are not allowed to change this record.'],
  [/duplicate key value/i, 'This record already exists.'],
  [/invalid input syntax/i, 'Some fields have an invalid value.'],
  [/JWT expired/i, 'Your session expired. Please sign in again.'],
  [/failed to fetch|networkerror/i, 'Network error: cannot reach the Supabase API.'],
]

export function describeError(error: unknown): string {
  if (!error) return 'Something went wrong.'

  const raw =
    typeof error === 'string'
      ? error
      : error instanceof Error
        ? error.message
        : typeof error === 'object' && error !== null && 'message' in error
          ? String((error as { message: unknown }).message)
          : String(error)

  for (const [pattern, message] of MESSAGES) {
    if (pattern.test(raw)) return message
  }
  return raw
}
