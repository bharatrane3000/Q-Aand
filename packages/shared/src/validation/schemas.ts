import { z } from 'zod';

export const usernameSchema = z
  .string()
  .trim()
  .min(3, 'Username must be at least 3 characters')
  .max(32, 'Username cannot exceed 32 characters')
  .regex(
    /^[a-zA-Z0-9_.-]+$/,
    'Username may only contain letters, numbers, underscores, dots, and hyphens'
  );

export const registerSchema = z.object({
  email: z.string().trim().email('Please enter a valid email address'),
  password: z
    .string()
    .min(8, 'Password must be at least 8 characters')
    .max(128, 'Password is too long')
    .regex(/[A-Z]/, 'Password must contain at least one uppercase letter')
    .regex(/[a-z]/, 'Password must contain at least one lowercase letter')
    .regex(/[0-9]/, 'Password must contain at least one number'),
  username: usernameSchema,
  displayName: z
    .string()
    .trim()
    .min(2, 'Display name must be at least 2 characters')
    .max(80, 'Display name cannot exceed 80 characters'),
  country: z.string().trim().max(100).optional().default(''),
  preferredLanguage: z.string().trim().min(2).max(10).optional().default('en'),
});

export const loginSchema = z.object({
  email: z.string().trim().email('Please enter a valid email address'),
  password: z.string().min(1, 'Password is required'),
});

export const forgotPasswordSchema = z.object({
  email: z.string().trim().email('Please enter a valid email address'),
});

export const resetPasswordSchema = z
  .object({
    password: z
      .string()
      .min(8, 'Password must be at least 8 characters')
      .max(128),
    confirmPassword: z.string(),
  })
  .refine((data) => data.password === data.confirmPassword, {
    message: 'Passwords do not match',
    path: ['confirmPassword'],
  });

export const profileUpdateSchema = z.object({
  username: usernameSchema.optional(),
  display_name: z.string().trim().min(2).max(80),
  bio: z.string().trim().max(1000).default(''),
  country: z.string().trim().max(100).default(''),
  preferred_language: z.string().trim().min(2).max(10).default('en'),
  category_expertise: z.array(z.string().trim().min(1).max(60)).max(10).default([]),
  avatar_url: z.string().url().nullable().optional(),
});

export const attachmentSchema = z.object({
  name: z.string().min(1).max(200),
  url: z
    .string()
    .min(1)
    .refine(
      (val) => val.startsWith('http://') || val.startsWith('https://') || val.startsWith('/api/'),
      'Invalid attachment URL'
    ),
  path: z.string().min(1).max(500),
  mimeType: z.string().max(160).default('application/octet-stream'),
  size: z.number().int().positive(),
});

export const codeSnippetSchema = z.object({
  language: z.string().trim().min(1).max(40),
  code: z.string().min(1).max(15000),
  filename: z.string().trim().max(100).optional(),
});

export const createQuestionSchema = z.object({
  title: z
    .string()
    .trim()
    .min(10, 'Question title must be at least 10 characters')
    .max(240, 'Question title cannot exceed 240 characters'),
  body: z
    .string()
    .trim()
    .min(20, 'Please describe your question in at least 20 characters')
    .max(30000, 'Question description cannot exceed 30,000 characters'),
  category_id: z.string().uuid('Please choose a valid category'),
  tags: z
    .array(
      z
        .string()
        .trim()
        .min(2, 'Each tag must be at least 2 characters')
        .max(32, 'Each tag must be 32 characters or fewer')
    )
    .max(5, 'Maximum 5 tags allowed')
    .default([]),
  attachments: z.array(attachmentSchema).max(10).default([]),
  language_code: z.string().trim().min(2).max(10).default('en'),
  is_ai_assisted: z.boolean().optional().default(false),
  bounty_coins: z.coerce
    .number()
    .int()
    .min(0)
    .max(5000)
    .optional()
    .default(0)
    .refine((v) => v === 0 || v >= 25, 'Bounty must be 0 or at least 25 Helper Coins'),
});

export const updateQuestionSchema = z.object({
  title: z.string().trim().min(10).max(240).optional(),
  body: z.string().trim().min(20).max(30000).optional(),
  category_id: z.string().uuid().optional(),
  tags: z.array(z.string().trim().min(2).max(32)).max(5).optional(),
  status: z.enum(['open', 'closed', 'solved']).optional(),
  closed_reason: z.string().trim().max(500).nullable().optional(),
});

export const createAnswerSchema = z.object({
  question_id: z.string().uuid(),
  body: z
    .string()
    .trim()
    .min(10, 'Answer must be at least 10 characters')
    .max(30000, 'Answer cannot exceed 30,000 characters'),
  code_snippets: z.array(codeSnippetSchema).max(5).default([]),
  attachments: z.array(attachmentSchema).max(10).default([]),
  language_code: z.string().trim().min(2).max(10).default('en'),
});

export const updateAnswerSchema = z.object({
  body: z.string().trim().min(10).max(30000),
  code_snippets: z.array(codeSnippetSchema).max(5).optional(),
});

export const createCommentSchema = z.object({
  answer_id: z.string().uuid(),
  question_id: z.string().uuid(),
  parent_comment_id: z.string().uuid().nullable().optional().default(null),
  body: z
    .string()
    .trim()
    .min(2, 'Comment must be at least 2 characters')
    .max(2000, 'Comment cannot exceed 2,000 characters'),
});

export const voteSchema = z.object({
  target_type: z.enum(['question', 'answer', 'comment']),
  target_id: z.string().uuid(),
  value: z.union([z.literal(1), z.literal(-1), z.literal(0)]),
});

export const messageSchema = z.object({
  recipient_id: z.string().uuid(),
  body: z
    .string()
    .trim()
    .min(1, 'Message cannot be empty')
    .max(5000, 'Message cannot exceed 5,000 characters'),
});

export const expertApplicationSchema = z.object({
  category_id: z.string().uuid('Select your primary category of expertise'),
  full_legal_name: z.string().trim().min(2).max(120),
  headline: z
    .string()
    .trim()
    .min(5, 'Headline must be at least 5 characters')
    .max(140),
  credentials_summary: z
    .string()
    .trim()
    .min(20, 'Please summarize your credentials in at least 20 characters')
    .max(4000),
  years_experience: z.coerce.number().int().min(0).max(80),
  supporting_links: z.array(z.string().url('Invalid supporting URL')).max(5).default([]),
  proof_urls: z.array(attachmentSchema).max(5).default([]),
});

export const reportSchema = z.object({
  target_type: z.enum(['question', 'answer', 'comment', 'user', 'message']),
  target_id: z.string().uuid(),
  reason: z.enum([
    'spam',
    'harassment',
    'misinformation',
    'vote_manipulation',
    'duplicate_abuse',
    'inappropriate',
    'copyright',
    'other',
  ]),
  details: z.string().trim().max(2000).default(''),
});

export const pollCreateSchema = z.object({
  prompt: z.string().trim().min(5).max(280),
  category_id: z.string().uuid().nullable().optional().default(null),
  options: z.array(z.string().trim().min(1).max(120)).min(2).max(6),
});

export const categoryManageSchema = z.object({
  name: z.string().trim().min(2).max(60),
  slug: z
    .string()
    .trim()
    .min(2)
    .max(70)
    .regex(/^[a-z0-9-]+$/, 'Slug must contain lowercase letters, numbers, and hyphens only'),
  description: z.string().trim().max(500).default(''),
  icon: z.string().trim().min(1).max(40).default('HelpCircle'),
  color: z.string().trim().regex(/^#[0-9a-fA-F]{6}$/).default('#6366f1'),
  sort_order: z.coerce.number().int().min(0).max(999).default(0),
  is_active: z.boolean().default(true),
});

export const adminReputationActionSchema = z.object({
  user_id: z.string().uuid(),
  event_type: z.enum([
    'penalty_spam',
    'penalty_fake_votes',
    'penalty_self_vote',
    'penalty_vote_manipulation',
    'penalty_duplicate_abuse',
    'penalty_malicious',
    'admin_adjustment',
  ]),
  points_delta: z.coerce.number().int().min(-5000).max(5000),
  reason: z.string().trim().min(5, 'Audit reason is required').max(500),
});

export const appealSchema = z.object({
  appeal_text: z
    .string()
    .trim()
    .min(15, 'Please explain your appeal in at least 15 characters')
    .max(3000),
  moderation_log_id: z.string().uuid().nullable().optional().default(null),
});

export const aiAssistSchema = z.object({
  action: z.enum([
    'improve_question',
    'suggest_tags',
    'detect_duplicates',
    'summarize_discussion',
    'translate_assist',
  ]),
  title: z.string().max(300).optional(),
  text: z.string().min(3).max(20000),
  targetLanguage: z.string().min(2).max(10).optional().default('en'),
});

export const storePurchaseSchema = z.object({
  item_id: z.string().uuid('Invalid store item ID'),
  delivery_details: z
    .object({
      note: z.string().trim().max(500).optional().default(''),
      contact_email: z.string().trim().email('Invalid email').optional().or(z.literal('')),
    })
    .optional()
    .default({ note: '', contact_email: '' }),
});

export const storeEquipSchema = z.object({
  category: z.enum(['card_skin', 'profile_title', 'banner_theme']),
  item_slug: z.string().trim().max(80).nullable(),
});

export const bountyAttachSchema = z.object({
  question_id: z.string().uuid('Invalid question ID'),
  coins: z.coerce
    .number()
    .int()
    .min(25, 'Bounty must be at least 25 Helper Coins')
    .max(5000, 'Maximum bounty is 5,000 Helper Coins'),
});

export const adminStoreItemSchema = z.object({
  slug: z
    .string()
    .trim()
    .min(3)
    .max(70)
    .regex(/^[a-z0-9-]+$/, 'Slug must contain lowercase letters, numbers, and hyphens only'),
  name: z.string().trim().min(2).max(80),
  description: z.string().trim().min(5).max(500),
  category: z.enum([
    'card_skin',
    'profile_title',
    'banner_theme',
    'certificate',
    'coupon',
    'merch',
    'voucher',
  ]),
  price_coins: z.coerce.number().int().min(10).max(100000),
  min_rank: z
    .enum([
      'Bronze Helper',
      'Silver Helper',
      'Gold Helper',
      'Diamond Helper',
      'Legend Helper',
    ])
    .default('Bronze Helper'),
  requires_approval: z.boolean().default(false),
  stock_remaining: z.coerce.number().int().min(0).nullable().optional().default(null),
});

export const adminRedemptionReviewSchema = z.object({
  redemption_id: z.string().uuid(),
  status: z.enum(['approved', 'fulfilled', 'rejected']),
  reward_code: z.string().trim().max(120).optional().default(''),
  notes: z.string().trim().max(500).optional().default(''),
});

export const adminCoinGrantSchema = z.object({
  user_id: z.string().uuid(),
  coins_delta: z.coerce
    .number()
    .int()
    .min(-5000)
    .max(10000)
    .refine((v) => v !== 0, 'Coins adjustment cannot be 0'),
  reason: z.string().trim().min(5, 'Audit reason is required').max(300),
});
