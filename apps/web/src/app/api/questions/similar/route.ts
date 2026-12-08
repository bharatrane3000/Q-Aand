import { NextRequest, NextResponse } from 'next/server';
import { createServerSupabaseClient, isServerSupabaseConfigured } from '@/lib/supabase/server';

export async function GET(request: NextRequest) {
  const title = request.nextUrl.searchParams.get('title')?.trim() ?? '';
  if (title.length < 4 || !isServerSupabaseConfigured()) {
    return NextResponse.json({ suggestions: [] });
  }

  try {
    const supabase = await createServerSupabaseClient();
    const { data, error } = await supabase.rpc('suggest_similar_questions', {
      p_title: title,
      p_limit: 5,
    });
    if (error) {
      return NextResponse.json({ suggestions: [] });
    }
    return NextResponse.json({ suggestions: data ?? [] });
  } catch {
    return NextResponse.json({ suggestions: [] });
  }
}
