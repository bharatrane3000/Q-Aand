import React from 'react';
import Link from 'next/link';
import { Award } from 'lucide-react';
import { INITIAL_CATEGORIES, type Category } from '@globalqa/shared';
import { fetchCategories } from '@globalqa/supabase';
import { createServerSupabaseClient, isServerSupabaseConfigured } from '@/lib/supabase/server';
import { AppShell } from '@/components/ui/AppShell';

export const dynamic = 'force-dynamic';

export default async function CategoriesPage() {
  let categories: Array<Partial<Category> & { name: string; slug: string; description: string; color: string }> =
    [...INITIAL_CATEGORIES];

  if (isServerSupabaseConfigured()) {
    try {
      const supabase = await createServerSupabaseClient();
      const [dbCats, qCountsRes] = await Promise.all([
        fetchCategories(supabase),
        supabase.from('questions').select('category_id').neq('status', 'removed'),
      ]);
      const countMap = new Map<string, number>();
      for (const q of (qCountsRes.data ?? []) as Array<{ category_id?: string | null }>) {
        if (q.category_id) countMap.set(q.category_id, (countMap.get(q.category_id) ?? 0) + 1);
      }
      if (dbCats.length > 0) {
        categories = dbCats.map((cat) => ({
          ...cat,
          question_count: Math.max(cat.question_count ?? 0, countMap.get(cat.id) ?? 0),
        }));
      }
    } catch {
      // Fallback display of default categories metadata if DB not migrated yet
    }
  }

  return (
    <AppShell>
      <div className="space-y-6">
        <div>
          <h1 className="text-2xl font-bold">Knowledge Categories</h1>
          <p className="text-sm text-[var(--text-muted)]">
            Browse questions, experts, and top contributors across every domain.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {categories.map((cat) => (
            <Link
              key={cat.slug}
              href={`/categories/${cat.slug}`}
              className="card-surface p-5 hover:border-indigo-500/50 transition flex flex-col justify-between gap-4"
            >
              <div className="flex items-start gap-3">
                <div
                  style={{ backgroundColor: `${cat.color}20`, color: cat.color }}
                  className="w-11 h-11 rounded-xl flex items-center justify-center shrink-0"
                >
                  <Award className="w-5 h-5" />
                </div>
                <div className="space-y-1">
                  <h2 className="font-bold text-base">{cat.name}</h2>
                  <p className="text-xs text-[var(--text-muted)] leading-relaxed">
                    {cat.description}
                  </p>
                </div>
              </div>
              <div className="flex items-center justify-between text-xs pt-3 border-t border-[var(--border-subtle)] text-[var(--text-muted)]">
                <span>{(cat.question_count ?? 0).toLocaleString()} questions</span>
                <span className="text-indigo-400 font-semibold">Explore →</span>
              </div>
            </Link>
          ))}
        </div>
      </div>
    </AppShell>
  );
}
