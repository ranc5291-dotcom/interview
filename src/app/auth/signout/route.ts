import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@/utils/supabase/server';
import { hasSupabaseAuthCookie } from '@/utils/supabase/helpers';

export async function POST(request: NextRequest) {
  if (hasSupabaseAuthCookie(request.cookies.getAll())) {
    try {
      const supabase = await createClient();
      await supabase.auth.signOut();
    } catch {
      // Ignore unreachable Supabase during signout
    }
  }
  const response = NextResponse.redirect(new URL('/login', request.url));
  response.cookies.delete('veyrivo_guest');
  return response;
}

export async function GET(request: NextRequest) {
  return POST(request);
}
