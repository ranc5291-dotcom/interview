'use server'

import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'
import { cookies } from 'next/headers'
import { createClient } from '@/utils/supabase/server'

function formatAuthError(error: unknown, fallback: string): string {
  const message =
    error && typeof error === 'object' && 'message' in error && typeof error.message === 'string'
      ? error.message
      : ''
  const lower = message.toLowerCase()

  if (
    !message ||
    lower.includes('fetch failed') ||
    lower.includes('timed out') ||
    lower.includes('enotfound') ||
    lower.includes('network')
  ) {
    return 'Unable to reach Supabase authentication server. Please check NEXT_PUBLIC_SUPABASE_URL in .env.local (the project may be paused or unavailable), or use Continue as Guest.'
  }

  return message || fallback
}

export async function login(formData: FormData) {
  let errorMessage: string | null = null

  try {
    const supabase = await createClient()

    const data = {
      email: formData.get('email') as string,
      password: formData.get('password') as string,
    }

    const { error } = await supabase.auth.signInWithPassword(data)

    if (error) {
      errorMessage = formatAuthError(error, 'Could not authenticate user')
    }
  } catch (error) {
    errorMessage = formatAuthError(error, 'Could not authenticate user')
  }

  if (errorMessage) {
    redirect(`/login?message=${encodeURIComponent(errorMessage)}`)
  }

  const cookieStore = await cookies()
  cookieStore.delete('veyrivo_guest')

  revalidatePath('/', 'layout')
  redirect('/dashboard')
}

export async function signup(formData: FormData) {
  let errorMessage: string | null = null
  let needsEmailConfirmation = false

  try {
    const supabase = await createClient()

    const data = {
      email: formData.get('email') as string,
      password: formData.get('password') as string,
    }

    const { data: signUpData, error } = await supabase.auth.signUp(data)

    if (error) {
      errorMessage = formatAuthError(error, 'Could not create user')
    } else if (signUpData?.user && !signUpData.session) {
      needsEmailConfirmation = true
    }
  } catch (error) {
    errorMessage = formatAuthError(error, 'Could not create user')
  }

  if (errorMessage) {
    redirect(`/signup?message=${encodeURIComponent(errorMessage)}`)
  }

  if (needsEmailConfirmation) {
    redirect('/login?message=Check+your+email+to+confirm+your+account+before+logging+in')
  }

  const cookieStore = await cookies()
  cookieStore.delete('veyrivo_guest')

  revalidatePath('/', 'layout')
  redirect('/dashboard')
}

export async function continueAsGuest() {
  const cookieStore = await cookies()
  cookieStore.set('veyrivo_guest', 'true', {
    path: '/',
    httpOnly: true,
    sameSite: 'lax',
    maxAge: 60 * 60 * 24 * 7, // 7 days
  })

  revalidatePath('/', 'layout')
  redirect('/dashboard')
}

