'use client';

import React, { useId, useState } from 'react';
import {
  Check,
  Copy,
  Crown,
  Download,
  Gem,
  Lock,
  Shield,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import {
  CONTRIBUTION_TIER_META,
  RANK_LEVELS,
  SILVER_CARD_UNLOCK_POINTS,
  formatNumberCompact,
  getUserIdCardTheme,
  type RankIdCardData,
} from '@globalqa/shared';
import { downloadRankIdCardPng } from '@/lib/export-id-card';

export function UserRankIdCard({
  card,
  variant = 'hero',
}: {
  card: RankIdCardData;
  variant?: 'hero' | 'showcase';
}) {
  const rawUid = useId();
  const uid = rawUid.replace(/[^a-zA-Z0-9_-]/g, '');
  const theme = getUserIdCardTheme(card.rankLevel, card.equippedCardSkin);
  const tierMeta = CONTRIBUTION_TIER_META[card.contributionTier];
  const [tilt, setTilt] = useState({ rx: 0, ry: 0, mx: 50, my: 35 });
  const [downloading, setDownloading] = useState(false);
  const [copied, setCopied] = useState(false);

  if (!card.unlocked) {
    return null;
  }

  const isShowcase = variant === 'showcase';
  const initials =
    card.displayName
      .split(/\s+/)
      .slice(0, 2)
      .map((p) => p.charAt(0).toUpperCase())
      .join('') || 'QA';

  const tierIcon =
    theme.crestVariant === 'mythic' || theme.crestVariant === 'crown'
      ? Crown
      : theme.crestVariant === 'diamond'
      ? Gem
      : ShieldCheck;
  const CrestIcon = tierIcon;

  const handleMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    if (typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      return;
    }
    const rect = e.currentTarget.getBoundingClientRect();
    const px = (e.clientX - rect.left) / Math.max(1, rect.width);
    const py = (e.clientY - rect.top) / Math.max(1, rect.height);
    setTilt({
      rx: (0.5 - py) * 10,
      ry: (px - 0.5) * 12,
      mx: Math.round(px * 100),
      my: Math.round(py * 100),
    });
  };

  const resetTilt = () => setTilt({ rx: 0, ry: 0, mx: 50, my: 35 });

  const handleDownload = async () => {
    setDownloading(true);
    try {
      await downloadRankIdCardPng(card);
    } finally {
      setDownloading(false);
    }
  };

  const handleCopyShareUrl = async () => {
    try {
      const origin = typeof window !== 'undefined' ? window.location.origin : '';
      await navigator.clipboard.writeText(`${origin}/profile/${card.username}#rank-id-card`);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Clipboard API unavailable
    }
  };

  return (
    <div className={isShowcase ? 'flex flex-col items-center' : 'flex flex-col items-center gap-4'}>
      {/* Interactive 3D Shield Card Container */}
      <div
        onMouseMove={handleMouseMove}
        onMouseLeave={resetTilt}
        className={`relative select-none transition-transform duration-200 ease-out ${
          isShowcase ? 'w-[218px] h-[278px]' : 'w-[300px] sm:w-[320px] h-[384px] sm:h-[410px]'
        }`}
        style={{
          transform: `perspective(950px) rotateX(${tilt.rx}deg) rotateY(${tilt.ry}deg)`,
          filter: `drop-shadow(0 16px 28px ${theme.glowColor})`,
        }}
      >
        <svg
          viewBox="0 0 320 410"
          className="w-full h-full overflow-visible"
          role="img"
          aria-label={`${card.displayName} — ${card.rankLevel} Official GlobalQA ID Card`}
        >
          <defs>
            <linearGradient id={`bezel-${uid}`} x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor={theme.frameHighlight} />
              <stop offset="28%" stopColor={theme.framePrimary} />
              <stop offset="65%" stopColor={theme.frameSecondary} />
              <stop offset="100%" stopColor={theme.frameHighlight} />
            </linearGradient>

            <linearGradient id={`surface-${uid}`} x1="0%" y1="0%" x2="0%" y2="100%">
              <stop offset="0%" stopColor={theme.surfaceTop} />
              <stop offset="60%" stopColor={theme.surfaceBottom} />
              <stop offset="100%" stopColor="#05070c" />
            </linearGradient>

            <linearGradient id={`vignette-${uid}`} x1="0%" y1="0%" x2="0%" y2="100%">
              <stop offset="0%" stopColor={theme.surfaceBottom} stopOpacity="0" />
              <stop offset="65%" stopColor={theme.surfaceBottom} stopOpacity="0.6" />
              <stop offset="100%" stopColor={theme.surfaceBottom} stopOpacity="0.98" />
            </linearGradient>

            <radialGradient
              id={`glare-${uid}`}
              cx={`${tilt.mx}%`}
              cy={`${tilt.my}%`}
              r="55%"
            >
              <stop offset="0%" stopColor="#ffffff" stopOpacity="0.22" />
              <stop offset="50%" stopColor={theme.frameHighlight} stopOpacity="0.06" />
              <stop offset="100%" stopColor="#ffffff" stopOpacity="0" />
            </radialGradient>

            <clipPath id={`inner-clip-${uid}`}>
              <path d="M160 44 L252 62 L272 86 L260 286 L214 342 L160 374 L106 342 L60 286 L48 86 L68 62 Z" />
            </clipPath>

            <clipPath id={`avatar-clip-${uid}`}>
              <path d="M108 58 L254 66 L266 94 L256 226 L104 226 Z" />
            </clipPath>
          </defs>

          {/* Outer Ornate Winged Shield Silhouette */}
          <path
            d="M160 12 L176 34 L196 42 L256 48 L302 68 L280 96 L306 116 L282 142 L298 164 L274 190 L264 294 L222 356 L160 398 L98 356 L56 294 L46 190 L22 164 L38 142 L14 116 L40 96 L18 68 L64 48 L124 42 L144 34 Z"
            fill={`url(#bezel-${uid})`}
            stroke={theme.frameHighlight}
            strokeWidth="1.4"
            strokeLinejoin="round"
          />

          {/* Secondary Dark Armor Bevel Inlay */}
          <path
            d="M160 30 L248 54 L282 78 L270 182 L262 290 L218 348 L160 384 L102 348 L58 290 L50 182 L38 78 L72 54 Z"
            fill="#070a12"
            stroke={theme.framePrimary}
            strokeWidth="1.5"
          />

          {/* Top Jewel Crest Finial */}
          <polygon
            points="160,15 170,29 160,41 150,29"
            fill={theme.frameHighlight}
            stroke={theme.frameSecondary}
            strokeWidth="1.4"
          />
          {theme.crestVariant === 'mythic' && (
            <>
              <polygon points="140,22 148,33 136,37" fill={theme.framePrimary} />
              <polygon points="180,22 172,33 184,37" fill={theme.framePrimary} />
            </>
          )}

          {/* Inner Dark Shield Surface */}
          <g clipPath={`url(#inner-clip-${uid})`}>
            <rect x="40" y="40" width="240" height="340" fill={`url(#surface-${uid})`} />

            {/* Subtle Diagonal Pattern */}
            <path
              d="M40 95 L280 35 M40 165 L280 105 M40 235 L280 175"
              stroke={theme.frameHighlight}
              strokeOpacity="0.06"
              strokeWidth="14"
            />

            {/* User Profile Picture or Radiant Monogram */}
            <g clipPath={`url(#avatar-clip-${uid})`}>
              {card.avatarUrl ? (
                <image
                  href={card.avatarUrl}
                  x="104"
                  y="56"
                  width="162"
                  height="172"
                  preserveAspectRatio="xMidYMin slice"
                />
              ) : (
                <g>
                  <circle
                    cx="188"
                    cy="138"
                    r="56"
                    fill={theme.framePrimary}
                    fillOpacity="0.14"
                    stroke={theme.framePrimary}
                    strokeWidth="2"
                    strokeOpacity="0.45"
                  />
                  <text
                    x="188"
                    y="153"
                    textAnchor="middle"
                    fill={theme.frameHighlight}
                    fontSize="44"
                    fontWeight="900"
                    fontFamily="system-ui, -apple-system, sans-serif"
                  >
                    {initials}
                  </text>
                </g>
              )}
            </g>

            {/* Portrait Bottom Vignette */}
            <rect x="44" y="150" width="232" height="82" fill={`url(#vignette-${uid})`} />

            {/* Left Rating Column (Dream Cricket Style Power Score) */}
            <g>
              <rect
                x="54"
                y="72"
                width="58"
                height="112"
                rx="10"
                fill="#070a12"
                fillOpacity="0.72"
                stroke={theme.framePrimary}
                strokeOpacity="0.45"
                strokeWidth="1"
              />
              <text
                x="83"
                y="112"
                textAnchor="middle"
                fill={theme.frameHighlight}
                fontSize="26"
                fontWeight="900"
                fontFamily="system-ui, -apple-system, sans-serif"
                letterSpacing="-0.5"
              >
                {formatNumberCompact(card.reputationPoints)}
              </text>
              <text
                x="83"
                y="129"
                textAnchor="middle"
                fill={theme.framePrimary}
                fontSize="8.5"
                fontWeight="800"
                letterSpacing="1.2"
                fontFamily="system-ui, -apple-system, sans-serif"
              >
                REP PTS
              </text>
              <line
                x1="66"
                y1="140"
                x2="100"
                y2="140"
                stroke={theme.framePrimary}
                strokeOpacity="0.4"
              />
              <text
                x="83"
                y="158"
                textAnchor="middle"
                fill="#ffffff"
                fontSize="11"
                fontWeight="800"
                letterSpacing="1"
                fontFamily="system-ui, -apple-system, sans-serif"
              >
                {theme.code}
              </text>
              <text
                x="83"
                y="172"
                textAnchor="middle"
                fill="#94a3b8"
                fontSize="7"
                fontWeight="700"
                letterSpacing="0.8"
                fontFamily="system-ui, -apple-system, sans-serif"
              >
                GLOBALQA
              </text>
            </g>

            {/* Top-Right Credential Seal */}
            {card.contributionTier !== 'normal_member' && (
              <g>
                <rect
                  x="194"
                  y="68"
                  width="68"
                  height="20"
                  rx="10"
                  fill={card.contributionTier === 'verified_expert' ? '#064e3b' : '#312e81'}
                  stroke={card.contributionTier === 'verified_expert' ? '#34d399' : '#818cf8'}
                  strokeWidth="1"
                />
                <text
                  x="228"
                  y="81"
                  textAnchor="middle"
                  fill={card.contributionTier === 'verified_expert' ? '#6ee7b7' : '#c7d2fe'}
                  fontSize="7.5"
                  fontWeight="800"
                  letterSpacing="0.8"
                  fontFamily="system-ui, -apple-system, sans-serif"
                >
                  {card.contributionTier === 'verified_expert' ? '✓ EXPERT' : '★ EXP'}
                </text>
              </g>
            )}

            {/* Holographic Hover Glare */}
            <rect
              x="40"
              y="40"
              width="240"
              height="340"
              fill={`url(#glare-${uid})`}
              style={{ pointerEvents: 'none' }}
            />
          </g>

          {/* Inner Shield Metallic Trim */}
          <path
            d="M160 44 L252 62 L272 86 L260 286 L214 342 L160 374 L106 342 L60 286 L48 86 L68 62 Z"
            fill="none"
            stroke={`url(#bezel-${uid})`}
            strokeWidth="2.4"
          />

          {/* Horizontal Angled Metallic Nameplate Banner */}
          <g>
            <polygon
              points="18,224 302,224 282,292 38,292"
              fill={theme.nameplateBg}
              stroke={`url(#bezel-${uid})`}
              strokeWidth="3"
              strokeLinejoin="round"
            />
            <polygon
              points="26,230 294,230 278,286 42,286"
              fill="none"
              stroke={theme.frameHighlight}
              strokeOpacity="0.28"
              strokeWidth="1"
            />
            <text
              x="160"
              y="243"
              textAnchor="middle"
              fill={theme.framePrimary}
              fontSize="8.5"
              fontWeight="800"
              letterSpacing="2"
              fontFamily="system-ui, -apple-system, sans-serif"
            >
              {theme.editionTitle}
            </text>
            <text
              x="160"
              y="265"
              textAnchor="middle"
              fill="#ffffff"
              fontSize="16.5"
              fontWeight="900"
              letterSpacing="0.6"
              fontFamily="system-ui, -apple-system, sans-serif"
            >
              {card.displayName.toUpperCase().slice(0, 20)}
            </text>
            <text
              x="160"
              y="281"
              textAnchor="middle"
              fill="#cbd5e1"
              fontSize="9.5"
              fontWeight="600"
              fontFamily="system-ui, -apple-system, sans-serif"
            >
              {(card.country ? `@${card.username} • ${card.country}` : `@${card.username}`).slice(
                0,
                32
              )}
            </text>
          </g>

          {/* Bottom Stats Strip */}
          <g>
            <text
              x="104"
              y="320"
              textAnchor="middle"
              fill="#ffffff"
              fontSize="15"
              fontWeight="900"
              fontFamily="system-ui, -apple-system, sans-serif"
            >
              {card.answersCount}
            </text>
            <text
              x="104"
              y="333"
              textAnchor="middle"
              fill={theme.framePrimary}
              fontSize="7.5"
              fontWeight="800"
              letterSpacing="0.8"
              fontFamily="system-ui, -apple-system, sans-serif"
            >
              ANSWERS
            </text>

            <line
              x1="132"
              y1="305"
              x2="132"
              y2="335"
              stroke={theme.framePrimary}
              strokeOpacity="0.35"
            />

            <text
              x="160"
              y="320"
              textAnchor="middle"
              fill="#ffffff"
              fontSize="15"
              fontWeight="900"
              fontFamily="system-ui, -apple-system, sans-serif"
            >
              {card.bestAnswersCount}
            </text>
            <text
              x="160"
              y="333"
              textAnchor="middle"
              fill={theme.framePrimary}
              fontSize="7.5"
              fontWeight="800"
              letterSpacing="0.8"
              fontFamily="system-ui, -apple-system, sans-serif"
            >
              BEST ANS
            </text>

            <line
              x1="188"
              y1="305"
              x2="188"
              y2="335"
              stroke={theme.framePrimary}
              strokeOpacity="0.35"
            />

            <text
              x="216"
              y="320"
              textAnchor="middle"
              fill="#ffffff"
              fontSize="15"
              fontWeight="900"
              fontFamily="system-ui, -apple-system, sans-serif"
            >
              {card.memberSinceYear ?? card.helpfulCount ?? 0}
            </text>
            <text
              x="216"
              y="333"
              textAnchor="middle"
              fill={theme.framePrimary}
              fontSize="7.5"
              fontWeight="800"
              letterSpacing="0.8"
              fontFamily="system-ui, -apple-system, sans-serif"
            >
              {card.memberSinceYear ? 'SINCE' : 'HELPFUL'}
            </text>
          </g>

          {/* Serial Number at Shield Apex */}
          <text
            x="160"
            y="360"
            textAnchor="middle"
            fill={theme.frameHighlight}
            fontSize="9"
            fontWeight="700"
            letterSpacing="1.2"
            fontFamily="ui-monospace, SFMono-Regular, monospace"
          >
            {card.serialId}
          </text>
        </svg>
      </div>

      {/* Hero Actions & Verification Stamp */}
      {!isShowcase && (
        <div className="w-full max-w-[330px] space-y-2.5 text-center">
          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full border border-white/15 bg-white/5 text-xs font-semibold flex-wrap justify-center">
            <CrestIcon className="w-3.5 h-3.5" style={{ color: theme.frameHighlight }} />
            <span style={{ color: theme.frameHighlight }}>{card.rankLevel}</span>
            <span className="text-[var(--text-muted)]">•</span>
            <span style={{ color: tierMeta.color }}>{tierMeta.label}</span>
            {card.equippedTitle ? (
              <>
                <span className="text-[var(--text-muted)]">•</span>
                <span className="text-amber-300">{card.equippedTitle}</span>
              </>
            ) : null}
          </div>

          <div className="flex flex-wrap items-center justify-center gap-2">
            <button
              type="button"
              onClick={() => void handleDownload()}
              disabled={downloading}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold transition disabled:opacity-60"
            >
              <Download className="w-3.5 h-3.5" />
              <span>{downloading ? 'Rendering PNG...' : 'Download ID Card'}</span>
            </button>

            <button
              type="button"
              onClick={() => void handleCopyShareUrl()}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] hover:border-indigo-500/40 text-xs font-semibold transition"
            >
              {copied ? (
                <>
                  <Check className="w-3.5 h-3.5 text-emerald-400" />
                  <span className="text-emerald-300">Copied Link</span>
                </>
              ) : (
                <>
                  <Copy className="w-3.5 h-3.5" />
                  <span>Share ID Card</span>
                </>
              )}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

export function LockedRankIdCardBanner({
  reputationPoints,
  displayName,
}: {
  reputationPoints: number;
  displayName: string;
}) {
  const safePts = Math.max(0, reputationPoints);
  const remaining = Math.max(0, SILVER_CARD_UNLOCK_POINTS - safePts);
  const pct = Math.min(100, Math.round((safePts / SILVER_CARD_UNLOCK_POINTS) * 100));

  return (
    <div
      id="rank-id-card"
      className="card-surface p-5 sm:p-6 border-slate-500/30 bg-gradient-to-br from-slate-900/80 via-[#0d1424] to-[#090d16]"
    >
      <div className="flex flex-col sm:flex-row items-center gap-5">
        {/* Mini Locked Shield Silhouette */}
        <div className="w-28 h-32 shrink-0 relative flex flex-col items-center justify-center rounded-2xl border border-dashed border-slate-500/50 bg-slate-950/70">
          <Shield className="w-11 h-11 text-slate-600" />
          <div className="mt-1 inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-slate-800 text-[10px] font-bold text-slate-300 border border-slate-600/50">
            <Lock className="w-3 h-3 text-slate-400" />
            <span>500+ PTS</span>
          </div>
        </div>

        <div className="flex-1 space-y-3 text-center sm:text-left">
          <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-300">
            <Sparkles className="w-4 h-4 text-indigo-400" />
            <span>Collectible Shield User ID Card</span>
          </div>
          <h3 className="text-base sm:text-lg font-bold text-white">
            Unlock {displayName}&apos;s Official ID Card at Silver Helper
          </h3>
          <p className="text-xs text-[var(--text-muted)] leading-relaxed">
            Contributors who reach <strong>Silver Helper (500+ points)</strong> or higher unlock an
            official metallic Shield ID Card with their profile photo, stats, unique serial ID, and
            PNG export. Need <strong>{remaining.toLocaleString()} more points</strong> to unlock.
          </p>

          <div className="space-y-1.5 max-w-md mx-auto sm:mx-0">
            <div className="flex justify-between text-[11px] font-semibold">
              <span className="text-slate-300">
                {safePts.toLocaleString()} / {SILVER_CARD_UNLOCK_POINTS} pts
              </span>
              <span className="text-indigo-300">{pct}% unlocked</span>
            </div>
            <div className="h-2 rounded-full bg-white/10 overflow-hidden">
              <div
                className="h-full bg-gradient-to-r from-slate-400 to-indigo-400 transition-all"
                style={{ width: `${pct}%` }}
              />
            </div>
          </div>

          <div className="flex flex-wrap justify-center sm:justify-start gap-1.5 pt-1">
            {RANK_LEVELS.filter((r) => r.minPoints >= SILVER_CARD_UNLOCK_POINTS).map((tier) => {
              const t = getUserIdCardTheme(tier.level);
              return (
                <span
                  key={tier.level}
                  style={{ borderColor: `${t.framePrimary}55`, color: t.frameHighlight }}
                  className="px-2.5 py-0.5 rounded-full border bg-white/5 text-[10px] font-bold"
                >
                  {tier.level} ({tier.minPoints.toLocaleString()}+)
                </span>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
