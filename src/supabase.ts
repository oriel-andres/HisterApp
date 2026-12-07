import { createClient } from '@supabase/supabase-js'

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined
const key = import.meta.env.VITE_SUPABASE_KEY as string | undefined

export const hasSupabase = !!url && !!key
export const supabase = createClient(url ?? 'http://localhost', key ?? 'x', {
  auth: { persistSession: false },
})

/** Llama una función RPC y lanza un Error legible si falla. */
export async function rpc<T = unknown>(fn: string, args: Record<string, unknown>): Promise<T> {
  const { data, error } = await supabase.rpc(fn, args)
  if (error) throw new Error(error.message)
  return data as T
}
