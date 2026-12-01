import { FunctionsHttpError } from '@supabase/supabase-js'
import { supabase } from './supabase'

/** Every AI call goes through the ai-gateway Edge Function (budget + routing + logging). */
export async function ai<T>(task: string, body: Record<string, unknown> = {}): Promise<T> {
  const { data, error } = await supabase.functions.invoke('ai-gateway', { body: { task, ...body } })
  if (error) {
    if (error instanceof FunctionsHttpError) {
      const detail = await error.context.json().catch(() => null)
      throw new Error(detail?.error ?? error.message)
    }
    throw new Error(error.message)
  }
  return data as T
}

export interface Budget {
  spent: number
  budget: number
}

export const aiBudget = () => ai<Budget>('budget')
