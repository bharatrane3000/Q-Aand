import React from 'react';
import { Image, Text, View } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import {
  CONTRIBUTION_TIER_META,
  SILVER_CARD_UNLOCK_POINTS,
  formatNumberCompact,
  getUserIdCardTheme,
  profileToRankCardData,
  type Profile,
} from '@globalqa/shared';
import type { ThemePalette } from '../context/MobileAuthContext';
import { resolveAttachmentUrl } from '../lib/attachments';

export function MobileRankIdCard({
  profile,
  theme,
}: {
  profile: Profile;
  theme: ThemePalette;
}) {
  const card = profileToRankCardData(profile);
  const cardTheme = getUserIdCardTheme(card.rankLevel, card.equippedCardSkin);
  const tierMeta = CONTRIBUTION_TIER_META[card.contributionTier];

  if (!card.unlocked) {
    const safePts = Math.max(0, card.reputationPoints);
    const remaining = Math.max(0, SILVER_CARD_UNLOCK_POINTS - safePts);
    const pct = Math.min(100, Math.round((safePts / SILVER_CARD_UNLOCK_POINTS) * 100));

    return (
      <View
        style={{
          backgroundColor: '#0c1220',
          borderColor: 'rgba(148,163,184,0.35)',
          borderWidth: 1,
          borderStyle: 'dashed',
          borderRadius: 16,
          padding: 16,
          gap: 10,
        }}
      >
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
          <View
            style={{
              width: 44,
              height: 44,
              borderRadius: 12,
              backgroundColor: 'rgba(148,163,184,0.12)',
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <MaterialCommunityIcons name="shield-lock-outline" size={24} color="#94a3b8" />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={{ color: '#f8fafc', fontSize: 14, fontWeight: '800' }}>
              Shield User ID Card Locked
            </Text>
            <Text style={{ color: theme.textMuted, fontSize: 12 }}>
              Unlock at Silver Helper ({SILVER_CARD_UNLOCK_POINTS}+ pts) • {remaining} pts left
            </Text>
          </View>
        </View>

        <View
          style={{
            height: 7,
            backgroundColor: 'rgba(255,255,255,0.08)',
            borderRadius: 999,
            overflow: 'hidden',
          }}
        >
          <View
            style={{
              width: `${pct}%`,
              height: '100%',
              backgroundColor: '#818cf8',
            }}
          />
        </View>
      </View>
    );
  }

  const initials =
    card.displayName
      .split(/\s+/)
      .slice(0, 2)
      .map((p) => p.charAt(0).toUpperCase())
      .join('') || 'QA';

  const avatarUri = card.avatarUrl ? resolveAttachmentUrl(card.avatarUrl) : null;
  const crestIconName =
    cardTheme.crestVariant === 'mythic' || cardTheme.crestVariant === 'crown'
      ? 'crown'
      : cardTheme.crestVariant === 'diamond'
      ? 'diamond-stone'
      : 'shield-star';

  return (
    <View
      style={{
        backgroundColor: cardTheme.surfaceBottom,
        borderColor: cardTheme.framePrimary,
        borderWidth: 2.5,
        borderRadius: 22,
        padding: 4,
        shadowColor: cardTheme.framePrimary,
        shadowOpacity: 0.45,
        shadowRadius: 14,
        elevation: 8,
      }}
    >
      <View
        style={{
          backgroundColor: cardTheme.surfaceTop,
          borderColor: `${cardTheme.frameHighlight}66`,
          borderWidth: 1,
          borderRadius: 18,
          overflow: 'hidden',
          paddingTop: 12,
          paddingBottom: 14,
          gap: 12,
        }}
      >
        {/* Top Crest Crown Header */}
        <View
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: 'space-between',
            paddingHorizontal: 14,
          }}
        >
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
            <MaterialCommunityIcons
              name={crestIconName}
              size={18}
              color={cardTheme.frameHighlight}
            />
            <Text
              style={{
                color: cardTheme.frameHighlight,
                fontSize: 10,
                fontWeight: '900',
                letterSpacing: 1.4,
              }}
            >
              {cardTheme.editionTitle}
            </Text>
          </View>

          {card.contributionTier !== 'normal_member' ? (
            <View
              style={{
                backgroundColor:
                  card.contributionTier === 'verified_expert'
                    ? 'rgba(16,185,129,0.2)'
                    : 'rgba(129,140,248,0.2)',
                borderColor:
                  card.contributionTier === 'verified_expert' ? '#10b981' : '#818cf8',
                borderWidth: 1,
                borderRadius: 999,
                paddingHorizontal: 8,
                paddingVertical: 2,
              }}
            >
              <Text
                style={{
                  color: tierMeta.color,
                  fontSize: 9,
                  fontWeight: '800',
                }}
              >
                {card.contributionTier === 'verified_expert' ? '✓ VERIFIED EXPERT' : '★ EXP'}
              </Text>
            </View>
          ) : (
            <Text style={{ color: '#94a3b8', fontSize: 10, fontWeight: '700' }}>GLOBALQA ID</Text>
          )}
        </View>

        {/* Power Score + Portrait Row */}
        <View
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            paddingHorizontal: 16,
            gap: 14,
          }}
        >
          <View
            style={{
              width: 82,
              backgroundColor: 'rgba(7,10,18,0.75)',
              borderColor: `${cardTheme.framePrimary}66`,
              borderWidth: 1,
              borderRadius: 12,
              paddingVertical: 10,
              alignItems: 'center',
              gap: 2,
            }}
          >
            <Text style={{ color: cardTheme.frameHighlight, fontSize: 24, fontWeight: '900' }}>
              {formatNumberCompact(card.reputationPoints)}
            </Text>
            <Text
              style={{
                color: cardTheme.framePrimary,
                fontSize: 9,
                fontWeight: '800',
                letterSpacing: 1,
              }}
            >
              REP PTS
            </Text>
            <View
              style={{
                width: 34,
                height: 1,
                backgroundColor: `${cardTheme.framePrimary}55`,
                marginVertical: 4,
              }}
            />
            <Text style={{ color: '#ffffff', fontSize: 11, fontWeight: '800', letterSpacing: 1 }}>
              {cardTheme.code}
            </Text>
          </View>

          <View style={{ flex: 1, alignItems: 'center' }}>
            {avatarUri ? (
              <Image
                source={{ uri: avatarUri }}
                style={{
                  width: 104,
                  height: 104,
                  borderRadius: 24,
                  borderWidth: 2,
                  borderColor: cardTheme.frameHighlight,
                }}
              />
            ) : (
              <View
                style={{
                  width: 104,
                  height: 104,
                  borderRadius: 24,
                  borderWidth: 2,
                  borderColor: cardTheme.framePrimary,
                  backgroundColor: 'rgba(255,255,255,0.06)',
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <Text
                  style={{ color: cardTheme.frameHighlight, fontSize: 34, fontWeight: '900' }}
                >
                  {initials}
                </Text>
              </View>
            )}
          </View>
        </View>

        {/* Metallic Nameplate Ribbon */}
        <View
          style={{
            backgroundColor: cardTheme.nameplateBg,
            borderTopWidth: 2,
            borderBottomWidth: 2,
            borderColor: cardTheme.framePrimary,
            paddingVertical: 10,
            paddingHorizontal: 14,
            alignItems: 'center',
            gap: 2,
          }}
        >
          <Text
            numberOfLines={1}
            style={{
              color: '#ffffff',
              fontSize: 18,
              fontWeight: '900',
              letterSpacing: 0.8,
            }}
          >
            {card.displayName.toUpperCase()}
          </Text>
          {card.equippedTitle ? (
            <Text style={{ color: cardTheme.frameHighlight, fontSize: 11, fontWeight: '800' }}>
              ★ {card.equippedTitle}
            </Text>
          ) : null}
          <Text style={{ color: '#cbd5e1', fontSize: 11, fontWeight: '600' }}>
            @{card.username}
            {card.country ? ` • ${card.country}` : ''} • {card.rankLevel}
          </Text>
        </View>

        {/* Bottom Stats + Serial */}
        <View style={{ gap: 8, paddingHorizontal: 16 }}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-around' }}>
            {[
              { label: 'ANSWERS', value: String(card.answersCount) },
              { label: 'BEST ANS', value: String(card.bestAnswersCount) },
              {
                label: card.memberSinceYear ? 'SINCE' : 'HELPFUL',
                value: card.memberSinceYear ?? String(card.helpfulCount ?? 0),
              },
            ].map((stat) => (
              <View key={stat.label} style={{ alignItems: 'center' }}>
                <Text style={{ color: '#ffffff', fontSize: 16, fontWeight: '900' }}>
                  {stat.value}
                </Text>
                <Text
                  style={{
                    color: cardTheme.framePrimary,
                    fontSize: 9,
                    fontWeight: '800',
                    letterSpacing: 0.8,
                  }}
                >
                  {stat.label}
                </Text>
              </View>
            ))}
          </View>

          <Text
            style={{
              color: cardTheme.frameHighlight,
              fontSize: 10,
              fontWeight: '700',
              letterSpacing: 1.5,
              textAlign: 'center',
            }}
          >
            {card.serialId}
          </Text>
        </View>
      </View>
    </View>
  );
}
