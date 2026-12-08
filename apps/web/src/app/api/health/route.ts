import { NextResponse } from 'next/server';
import { isServerSupabaseConfigured } from '@/lib/supabase/server';

export async function GET() {
  return NextResponse.json({
    ok: true,
    service: 'globalqa-web',
    supabaseConfigured: isServerSupabaseConfigured(),
    timestamp: new Date().toISOString(),
  });
}
