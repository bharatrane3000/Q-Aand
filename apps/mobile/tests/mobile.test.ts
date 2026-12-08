import { describe, it, expect } from 'vitest';
import {
  BRAND_NAME,
  RANK_LEVELS,
  createAnswerSchema,
  createQuestionSchema,
  getRankForPoints,
  translate,
} from '@globalqa/shared';

describe('GlobalQA Mobile Shared Integration', () => {
  it('exposes consistent brand, ranks, and multilingual labels for Android', () => {
    expect(BRAND_NAME).toBe('GlobalQA');
    expect(RANK_LEVELS).toHaveLength(5);
    expect(getRankForPoints(5500).level).toBe('Diamond Helper');
    expect(translate('hi', 'question.submitAnswer')).toContain('+2');
    expect(translate('mr', 'nav.profile')).toBe('प्रोफाइल');
  });

  it('validates mobile question & answer forms using shared Zod schemas', () => {
    expect(
      createQuestionSchema.safeParse({
        title: 'How do Expo push notifications work on Android 14?',
        body: 'Looking for clear steps to register an Expo Push Token and send alerts via Supabase.',
        category_id: '11111111-1111-1111-1111-111111111111',
        tags: ['expo', 'android'],
      }).success
    ).toBe(true);

    expect(
      createAnswerSchema.safeParse({
        question_id: '11111111-1111-1111-1111-111111111111',
        body: 'Request POST_NOTIFICATIONS permission and save the Expo push token in user_push_tokens.',
      }).success
    ).toBe(true);
  });
});
