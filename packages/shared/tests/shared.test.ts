import { describe, it, expect } from 'vitest';
import {
  INITIAL_CATEGORIES,
  RANK_LEVELS,
  SUPPORTED_LANGUAGES,
  createQuestionSchema,
  getNextRankProgress,
  getRankForPoints,
  registerSchema,
  translate,
  validateUploadFile,
} from '../src/index.js';

describe('@globalqa/shared', () => {
  it('exposes all 15 required categories and core languages', () => {
    expect(INITIAL_CATEGORIES).toHaveLength(15);
    expect(INITIAL_CATEGORIES.map((c) => c.name)).toContain('General Questions');
    expect(SUPPORTED_LANGUAGES.map((l) => l.code)).toEqual(
      expect.arrayContaining(['en', 'hi', 'mr'])
    );
  });

  it('computes rank tiers and next-rank progress accurately', () => {
    expect(RANK_LEVELS).toHaveLength(5);
    expect(getRankForPoints(0).level).toBe('Bronze Helper');
    expect(getRankForPoints(499).level).toBe('Bronze Helper');
    expect(getRankForPoints(500).level).toBe('Silver Helper');
    expect(getRankForPoints(1500).level).toBe('Gold Helper');
    expect(getRankForPoints(5000).level).toBe('Diamond Helper');
    expect(getRankForPoints(10000).level).toBe('Legend Helper');

    const progress = getNextRankProgress(1000);
    expect(progress.currentRank.level).toBe('Silver Helper');
    expect(progress.nextRank?.level).toBe('Gold Helper');
    expect(progress.pointsToNext).toBe(500);
    expect(progress.progressPercent).toBe(50);
  });

  it('validates registration, question creation, and file uploads cleanly', () => {
    expect(
      registerSchema.safeParse({
        email: 'user@example.com',
        password: 'Password123',
        username: 'global_dev',
        displayName: 'Global Dev',
      }).success
    ).toBe(true);

    expect(
      createQuestionSchema.safeParse({
        title: 'Short',
        body: 'Too short',
        category_id: 'not-a-uuid',
      }).success
    ).toBe(false);

    expect(
      validateUploadFile(
        { name: 'avatar.png', type: 'image/png', size: 1024 * 500 },
        'avatar'
      ).valid
    ).toBe(true);

    expect(
      validateUploadFile(
        { name: 'script.exe', type: 'application/x-msdownload', size: 1000 },
        'attachment'
      ).valid
    ).toBe(false);
  });

  it('translates UI keys in English, Hindi, and Marathi with fallback', () => {
    expect(translate('en', 'nav.ask')).toBe('Ask Question');
    expect(translate('hi', 'nav.ask')).toBe('प्रश्न पूछें');
    expect(translate('mr', 'nav.ask')).toBe('प्रश्न विचारा');
    expect(translate('fr', 'nav.ask')).toBe('Ask Question');
  });
});
