import { NextRequest, NextResponse } from 'next/server';
import { aiAssistSchema, INITIAL_CATEGORIES, slugify } from '@globalqa/shared';
import { createServerSupabaseClient, isServerSupabaseConfigured } from '@/lib/supabase/server';

async function callOptionalGemini(prompt: string): Promise<string | null> {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) return null;

  try {
    const res = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key=${encodeURIComponent(
        apiKey
      )}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [{ parts: [{ text: prompt }] }],
          generationConfig: { temperature: 0.3, maxOutputTokens: 512 },
        }),
      }
    );
    if (!res.ok) return null;
    const data = (await res.json()) as {
      candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
    };
    return data.candidates?.[0]?.content?.parts?.[0]?.text ?? null;
  } catch {
    return null;
  }
}

function extractSuggestedTags(input: string): string[] {
  const stop = new Set([
    'about', 'after', 'could', 'every', 'first', 'found', 'great', 'where',
    'which', 'while', 'would', 'their', 'there', 'these', 'those', 'using',
    'with', 'what', 'when', 'does', 'have', 'from', 'into', 'this', 'that',
    'your', 'question', 'help', 'problem', 'please', 'anyone',
  ]);
  const words = input
    .toLowerCase()
    .replace(/[^a-z0-9\s+#-]/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length >= 3 && !stop.has(w));

  const counts = new Map<string, number>();
  for (const w of words) {
    const tag = slugify(w);
    if (tag.length >= 2) {
      counts.set(tag, (counts.get(tag) ?? 0) + 1);
    }
  }
  return [...counts.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 5)
    .map(([t]) => t);
}

export async function POST(request: NextRequest) {
  try {
    if (process.env.AI_ASSISTANT_ENABLED === 'false') {
      return NextResponse.json(
        { error: 'AI assistance module is disabled by administrator settings.' },
        { status: 403 }
      );
    }

    const parsed = aiAssistSchema.safeParse(await request.json());
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? 'Invalid AI assist request' },
        { status: 400 }
      );
    }

    const { action, title = '', text, targetLanguage } = parsed.data;

    if (action === 'detect_duplicates') {
      if (!isServerSupabaseConfigured()) {
        return NextResponse.json({
          label: 'AI-Assisted Duplicate Check',
          content: 'No database connection configured for live duplicate search.',
        });
      }
      const supabase = await createServerSupabaseClient();
      const { data } = await supabase.rpc('suggest_similar_questions', {
        p_title: title || text,
        p_limit: 5,
      });
      const list = (data ?? []) as Array<{ id: string; title: string }>;
      return NextResponse.json({
        label: 'AI-Assisted Duplicate Check',
        content:
          list.length > 0
            ? list.map((q, i) => `${i + 1}. ${q.title} (/questions/${q.id})`).join('\n')
            : 'No close duplicates detected in the community archive.',
        duplicates: list,
      });
    }

    if (action === 'suggest_tags') {
      const combined = `${title} ${text}`;
      const tags = extractSuggestedTags(combined);
      const matchedCategory =
        INITIAL_CATEGORIES.find((c) =>
          combined.toLowerCase().includes(c.name.toLowerCase())
        )?.name ?? 'General Questions';

      return NextResponse.json({
        label: 'AI-Assisted Category & Tag Suggestions',
        content: `Suggested primary category: ${matchedCategory}`,
        suggestedTags: tags.length > 0 ? tags : ['discussion', 'help'],
      });
    }

    if (action === 'improve_question') {
      const llm = await callOptionalGemini(
        `Rewrite and structure this Q&A question so it is clear, concise, and easy for experts to answer. Keep all technical facts unchanged.\nTitle: ${title}\nBody: ${text}`
      );
      if (llm) {
        return NextResponse.json({
          label: 'AI-Assisted Clarity Improvement',
          content: llm,
        });
      }

      const structured = [
        text.trim(),
        '',
        '### Context & Goal',
        '- What I already tried: [describe steps taken or constraints]',
        '- Expected outcome: [describe what success looks like]',
      ].join('\n');

      return NextResponse.json({
        label: 'AI-Assisted Clarity Structure (Offline Mode)',
        content: structured,
      });
    }

    if (action === 'summarize_discussion') {
      const llm = await callOptionalGemini(
        `Summarize the key takeaways and proposed solutions from this Q&A discussion in 4 short bullet points. Clearly reflect only what contributors stated:\n\n${text}`
      );
      if (llm) {
        return NextResponse.json({
          label: 'AI-Assisted Discussion Summary',
          content: llm,
        });
      }

      const sentences = text
        .split(/(?<=[.!?])\s+/)
        .filter((s) => s.trim().length > 20)
        .slice(0, 4);
      return NextResponse.json({
        label: 'AI-Assisted Extractive Summary',
        content:
          sentences.length > 0
            ? sentences.map((s) => `• ${s.trim()}`).join('\n')
            : text.slice(0, 280),
      });
    }

    // translate_assist (never alters original stored answer)
    const llmTranslation = await callOptionalGemini(
      `Translate the following community post accurately into language code "${targetLanguage}". Preserve code blocks verbatim:\n\n${text}`
    );
    return NextResponse.json({
      label: `AI-Assisted Translation (${targetLanguage.toUpperCase()}) • Original Preserved`,
      content:
        llmTranslation ??
        `[Translation Assistance (${targetLanguage.toUpperCase()}) requires GEMINI_API_KEY in server environment. Original content remains unchanged below.]\n\n${text}`,
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'AI assist failed' },
      { status: 500 }
    );
  }
}
