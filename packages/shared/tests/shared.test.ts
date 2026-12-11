import { describe, it, expect } from 'vitest';
import {
  INITIAL_CATEGORIES,
  MAX_ATTACHMENT_BYTES,
  RANK_LEVELS,
  SUPPORTED_LANGUAGES,
  bountyAttachSchema,
  buildCollectorCardSerial,
  buildRankIdCardData,
  createAnswerSchema,
  createQuestionSchema,
  getNextRankProgress,
  getRankForPoints,
  getUserIdCardTheme,
  inferAttachmentMimeType,
  isRankCardUnlocked,
  registerSchema,
  storeEquipSchema,
  storePurchaseSchema,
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
        'avatar'
      ).valid
    ).toBe(false);

    for (const file of [
      { name: 'app-release.apk', type: '', size: 12 * 1024 * 1024 },
      { name: 'slides.pptx', type: 'application/vnd.openxmlformats-officedocument.presentationml.presentation', size: 2048 },
      { name: 'report.docx', type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', size: 4096 },
      { name: 'folder-bundle.zip', type: 'application/zip', size: 8192 },
      { name: 'installer.exe', type: 'application/x-msdownload', size: 4096 },
    ]) {
      expect(validateUploadFile(file, 'attachment').valid).toBe(true);
    }

    expect(
      validateUploadFile(
        { name: 'huge.zip', type: 'application/zip', size: MAX_ATTACHMENT_BYTES + 1 },
        'attachment'
      ).valid
    ).toBe(false);

    expect(inferAttachmentMimeType('build.apk', '')).toBe('application/vnd.android.package-archive');
    expect(
      createAnswerSchema.safeParse({
        question_id: '11111111-1111-1111-1111-111111111111',
        body: 'Here is the APK and zipped project folder for testing.',
        attachments: [
          {
            name: 'release.apk',
            url: '/api/local/storage/object/answer-attachments/u1/release.apk',
            path: 'u1/release.apk',
            mimeType: 'application/vnd.android.package-archive',
            size: 102400,
          },
        ],
      }).success
    ).toBe(true);
  });

  it('translates UI keys in English, Hindi, and Marathi with fallback', () => {
    expect(translate('en', 'nav.ask')).toBe('Ask Question');
    expect(translate('hi', 'nav.ask')).toBe('प्रश्न पूछें');
    expect(translate('mr', 'nav.ask')).toBe('प्रश्न विचारा');
    expect(translate('fr', 'nav.ask')).toBe('Ask Question');
  });

  it('unlocks User ID Card strictly at Silver Helper (500+ pts) and above', () => {
    expect(isRankCardUnlocked('Bronze Helper')).toBe(false);
    expect(isRankCardUnlocked(499)).toBe(false);
    expect(isRankCardUnlocked('Silver Helper')).toBe(true);
    expect(isRankCardUnlocked(500)).toBe(true);
    expect(isRankCardUnlocked('Gold Helper')).toBe(true);
    expect(isRankCardUnlocked('Diamond Helper')).toBe(true);
    expect(isRankCardUnlocked('Legend Helper')).toBe(true);

    expect(getUserIdCardTheme('Bronze Helper').unlocked).toBe(false);
    expect(getUserIdCardTheme('Silver Helper').editionTitle).toBe('SILVER ELITE');
    expect(getUserIdCardTheme('Gold Helper').editionTitle).toBe('GOLD CHAMPION');
    expect(getUserIdCardTheme('Diamond Helper').editionTitle).toBe('DIAMOND APEX');
    expect(getUserIdCardTheme('Legend Helper').editionTitle).toBe('MYTHIC LEGEND');

    expect(buildCollectorCardSerial('5e0cda6d-675d-495f-9649', 'Gold Helper')).toBe(
      'GQA-GLD-5E0CDA'
    );

    const lockedCard = buildRankIdCardData({
      userId: '11111111-1111-1111-1111-111111111111',
      username: 'newbie',
      displayName: 'Newbie Member',
      rankLevel: 'Bronze Helper',
      contributionTier: 'normal_member',
      reputationPoints: 120,
      answersCount: 3,
      bestAnswersCount: 0,
    });
    expect(lockedCard.unlocked).toBe(false);

    const silverCard = buildRankIdCardData({
      userId: 'ab12cd34-1111-1111-1111-111111111111',
      username: 'silver_pro',
      displayName: 'Silver Pro',
      rankLevel: 'Silver Helper',
      contributionTier: 'experienced_contributor',
      reputationPoints: 640,
      answersCount: 19,
      bestAnswersCount: 5,
    });
    expect(silverCard.unlocked).toBe(true);
    expect(silverCard.serialId).toBe('GQA-SLV-AB12CD');

    const neonTheme = getUserIdCardTheme('Silver Helper', 'skin-cyber-neon');
    expect(neonTheme.unlocked).toBe(true);
    expect(neonTheme.editionTitle).toBe('SLV • CYBER NEON');
    expect(neonTheme.framePrimary).toBe('#22d3ee');

    expect(
      bountyAttachSchema.safeParse({
        question_id: '11111111-1111-1111-1111-111111111111',
        coins: 100,
      }).success
    ).toBe(true);
    expect(
      bountyAttachSchema.safeParse({
        question_id: '11111111-1111-1111-1111-111111111111',
        coins: 10,
      }).success
    ).toBe(false);
    expect(
      storePurchaseSchema.safeParse({
        item_id: '11111111-1111-1111-1111-111111111111',
      }).success
    ).toBe(true);
    expect(
      storeEquipSchema.safeParse({
        category: 'card_skin',
        item_slug: null,
      }).success
    ).toBe(true);
  });
});
