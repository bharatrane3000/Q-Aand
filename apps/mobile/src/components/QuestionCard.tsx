import React from 'react';
import { Pressable, Text, View } from 'react-native';
import { formatRelativeTime, type Question } from '@globalqa/shared';
import { useMobileAuth } from '../context/MobileAuthContext';
import { MobileRankBadge, MobileTierBadge } from './RankBadge';

export function MobileQuestionCard({
  question,
  onPress,
}: {
  question: Question;
  onPress: () => void;
}) {
  const { theme } = useMobileAuth();

  return (
    <Pressable
      onPress={onPress}
      style={{
        backgroundColor: theme.bgSecondary,
        borderColor: theme.border,
        borderWidth: 1,
        borderRadius: 14,
        padding: 14,
        gap: 8,
      }}
    >
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, alignItems: 'center' }}>
        {question.category && (
          <View
            style={{
              backgroundColor: 'rgba(99,102,241,0.15)',
              paddingHorizontal: 8,
              paddingVertical: 3,
              borderRadius: 999,
            }}
          >
            <Text style={{ color: '#818cf8', fontSize: 11, fontWeight: '600' }}>
              {question.category.name}
            </Text>
          </View>
        )}
        {question.is_solved && (
          <View
            style={{
              backgroundColor: 'rgba(16,185,129,0.15)',
              paddingHorizontal: 8,
              paddingVertical: 3,
              borderRadius: 999,
            }}
          >
            <Text style={{ color: '#34d399', fontSize: 11, fontWeight: '700' }}>
              Solved
            </Text>
          </View>
        )}
        {(question.bounty_coins ?? 0) > 0 && (
          <View
            style={{
              backgroundColor: 'rgba(245,158,11,0.18)',
              paddingHorizontal: 8,
              paddingVertical: 3,
              borderRadius: 999,
            }}
          >
            <Text style={{ color: theme.amber, fontSize: 11, fontWeight: '800' }}>
              🪙 +{question.bounty_coins} Bounty
            </Text>
          </View>
        )}
      </View>

      <Text
        numberOfLines={2}
        style={{ color: theme.textPrimary, fontSize: 16, fontWeight: '700', lineHeight: 22 }}
      >
        {question.title}
      </Text>

      <Text numberOfLines={2} style={{ color: theme.textMuted, fontSize: 13 }}>
        {question.body.replace(/[#*`]/g, '')}
      </Text>

      <View
        style={{
          flexDirection: 'row',
          justifyContent: 'space-between',
          alignItems: 'center',
          paddingTop: 8,
          borderTopWidth: 1,
          borderTopColor: theme.border,
        }}
      >
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flexShrink: 1 }}>
          {question.author && (
            <>
              <Text style={{ color: theme.textSecondary, fontSize: 12, fontWeight: '600' }}>
                {question.author.display_name}
              </Text>
              <MobileRankBadge rank={question.author.rank_level} />
              {question.author.contribution_tier === 'verified_expert' && (
                <MobileTierBadge tier="verified_expert" />
              )}
            </>
          )}
        </View>

        <Text style={{ color: theme.textMuted, fontSize: 12 }}>
          ▲ {question.vote_score} • 💬 {question.answers_count} • {formatRelativeTime(question.created_at)}
        </Text>
      </View>
    </Pressable>
  );
}
