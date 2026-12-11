import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Pressable,
  ScrollView,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import {
  createAnswerSchema,
  createCommentSchema,
  formatRelativeTime,
  type Answer,
  type AttachmentMeta,
  type Question,
} from '@globalqa/shared';
import { fetchQuestionDetail } from '@globalqa/supabase';
import { isMobileSupabaseConfigured, supabase } from '../../src/lib/supabase';
import { useMobileAuth } from '../../src/context/MobileAuthContext';
import { MobileRankBadge, MobileTierBadge } from '../../src/components/RankBadge';
import {
  MobileAttachmentList,
  MobileAttachmentPickerBar,
} from '../../src/components/MobileAttachments';
import { pickAndUploadDocuments, pickAndUploadImage } from '../../src/lib/attachments';

export default function MobileQuestionDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const { userId, profile, theme } = useMobileAuth();

  const [question, setQuestion] = useState<Question | null>(null);
  const [answers, setAnswers] = useState<Answer[]>([]);
  const [loading, setLoading] = useState(true);
  const [answerText, setAnswerText] = useState('');
  const [answerAttachments, setAnswerAttachments] = useState<AttachmentMeta[]>([]);
  const [uploadingAttachment, setUploadingAttachment] = useState(false);
  const [commentText, setCommentText] = useState<Record<string, string>>({});
  const [submitting, setSubmitting] = useState(false);

  const load = useCallback(async () => {
    if (!id || !isMobileSupabaseConfigured()) {
      setLoading(false);
      return;
    }
    const { question: q, answers: a } = await fetchQuestionDetail(supabase, id, 'helpful');
    setQuestion(q);
    setAnswers(a);
    setLoading(false);
  }, [id]);

  useEffect(() => {
    void load();
  }, [load]);

  const vote = async (targetType: 'question' | 'answer', targetId: string, value: 1 | -1) => {
    if (!userId) {
      router.push('/login');
      return;
    }
    const { error } = await supabase.from('votes').upsert(
      { user_id: userId, target_type: targetType, target_id: targetId, value },
      { onConflict: 'user_id,target_type,target_id' }
    );
    if (error) Alert.alert('Vote Blocked', error.message);
    else await load();
  };

  const selectBest = async (answerId: string) => {
    if (!userId || !question) return;
    const { error } = await supabase.rpc('select_best_answer', {
      p_question_id: question.id,
      p_answer_id: answerId,
      p_actor_id: userId,
    });
    if (error) Alert.alert('Error', error.message);
    else await load();
  };

  const attachBounty = async (coins: number) => {
    if (!userId || !question) {
      router.push('/login');
      return;
    }
    const { error } = await supabase.rpc('add_question_bounty', {
      p_question_id: question.id,
      p_coins: coins,
      p_actor_id: userId,
    });
    if (error) Alert.alert('Bounty Notice', error.message);
    else {
      Alert.alert('Bounty Added', `+${coins} Helper Coins attached to this question!`);
      await load();
    }
  };

  const attachAnswerDocuments = async () => {
    if (!userId) {
      router.push('/login');
      return;
    }
    setUploadingAttachment(true);
    try {
      const { uploaded, errors } = await pickAndUploadDocuments({
        userId,
        bucket: 'answer-attachments',
        currentCount: answerAttachments.length,
      });
      if (uploaded.length > 0) {
        setAnswerAttachments((prev) => [...prev, ...uploaded]);
      }
      if (errors.length > 0) {
        Alert.alert('Attachment Notice', errors[0] ?? 'Upload failed.');
      }
    } finally {
      setUploadingAttachment(false);
    }
  };

  const attachAnswerImage = async () => {
    if (!userId) {
      router.push('/login');
      return;
    }
    setUploadingAttachment(true);
    try {
      const { uploaded, error: imgErr } = await pickAndUploadImage({
        userId,
        bucket: 'answer-attachments',
        currentCount: answerAttachments.length,
      });
      if (uploaded) {
        setAnswerAttachments((prev) => [...prev, uploaded]);
      }
      if (imgErr) {
        Alert.alert('Attachment Error', imgErr);
      }
    } finally {
      setUploadingAttachment(false);
    }
  };

  const submitAnswer = async () => {
    if (!userId || !question) {
      router.push('/login');
      return;
    }
    const parsed = createAnswerSchema.safeParse({
      question_id: question.id,
      body: answerText,
      attachments: answerAttachments,
      language_code: profile?.preferred_language ?? 'en',
    });
    if (!parsed.success) {
      Alert.alert('Validation', parsed.error.issues[0]?.message ?? 'Invalid answer');
      return;
    }
    setSubmitting(true);
    try {
      const { error } = await supabase.from('answers').insert({
        question_id: question.id,
        author_id: userId,
        body: parsed.data.body,
        attachments: parsed.data.attachments,
        language_code: parsed.data.language_code,
      });
      if (error) Alert.alert('Error', error.message);
      else {
        setAnswerText('');
        setAnswerAttachments([]);
        await load();
      }
    } finally {
      setSubmitting(false);
    }
  };

  const submitComment = async (answerId: string) => {
    if (!userId || !question) return;
    const body = (commentText[answerId] ?? '').trim();
    const parsed = createCommentSchema.safeParse({
      answer_id: answerId,
      question_id: question.id,
      body,
    });
    if (!parsed.success) {
      Alert.alert('Comment', parsed.error.issues[0]?.message ?? 'Comment too short');
      return;
    }
    const { error } = await supabase.from('comments').insert({
      ...parsed.data,
      author_id: userId,
    });
    if (error) Alert.alert('Error', error.message);
    else {
      setCommentText((prev) => ({ ...prev, [answerId]: '' }));
      await load();
    }
  };

  if (loading) {
    return (
      <View style={{ flex: 1, justifyContent: 'center', alignItems: 'center' }}>
        <ActivityIndicator color={theme.accent} />
      </View>
    );
  }

  if (!question) {
    return (
      <View style={{ flex: 1, justifyContent: 'center', alignItems: 'center', padding: 24 }}>
        <Text style={{ color: theme.textMuted }}>Question not found.</Text>
      </View>
    );
  }

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: theme.bgPrimary }}
      contentContainerStyle={{ padding: 16, gap: 14 }}
    >
      <View
        style={{
          backgroundColor: theme.bgSecondary,
          borderColor: theme.border,
          borderWidth: 1,
          borderRadius: 14,
          padding: 16,
          gap: 10,
        }}
      >
        <Text style={{ color: theme.textPrimary, fontSize: 19, fontWeight: '800', lineHeight: 26 }}>
          {question.title}
        </Text>
        <Text style={{ color: theme.textSecondary, fontSize: 14, lineHeight: 21 }}>
          {question.body}
        </Text>

        {((question.bounty_coins ?? 0) > 0 ||
          (userId === question.author_id && question.status === 'open' && !question.is_solved)) && (
          <View
            style={{
              backgroundColor: 'rgba(245,158,11,0.12)',
              borderColor: 'rgba(251,191,36,0.4)',
              borderWidth: 1,
              borderRadius: 10,
              padding: 10,
              gap: 6,
            }}
          >
            <Text style={{ color: theme.amber, fontSize: 12, fontWeight: '800' }}>
              {(question.bounty_coins ?? 0) > 0
                ? question.bounty_awarded_to
                  ? `✓ ${question.bounty_coins} Coins Bounty Awarded`
                  : `🪙 Active Bounty: +${question.bounty_coins} Coins for Best Answer`
                : '🪙 Attach a Helper Coin Bounty to get faster answers'}
            </Text>
            {userId === question.author_id &&
              question.status === 'open' &&
              !question.is_solved && (
                <View style={{ flexDirection: 'row', gap: 8 }}>
                  {[25, 50].map((amt) => (
                    <Pressable
                      key={amt}
                      onPress={() => void attachBounty(amt)}
                      style={{
                        backgroundColor: 'rgba(245,158,11,0.2)',
                        borderRadius: 8,
                        paddingHorizontal: 10,
                        paddingVertical: 5,
                      }}
                    >
                      <Text style={{ color: theme.amber, fontSize: 11, fontWeight: '800' }}>
                        +{amt} Coins
                      </Text>
                    </Pressable>
                  ))}
                </View>
              )}
          </View>
        )}

        <MobileAttachmentList attachments={question.attachments ?? []} theme={theme} />

        <View style={{ flexDirection: 'row', gap: 10, alignItems: 'center', paddingTop: 6 }}>
          <Pressable
            onPress={() => void vote('question', question.id, 1)}
            style={{ backgroundColor: theme.bgElevated, paddingHorizontal: 12, paddingVertical: 6, borderRadius: 8 }}
          >
            <Text style={{ color: theme.accent, fontWeight: '700' }}>▲ Upvote ({question.vote_score})</Text>
          </Pressable>
          <Pressable
            onPress={() => void vote('question', question.id, -1)}
            style={{ backgroundColor: theme.bgElevated, paddingHorizontal: 10, paddingVertical: 6, borderRadius: 8 }}
          >
            <Text style={{ color: theme.rose, fontWeight: '700' }}>▼</Text>
          </Pressable>
          {question.author && (
            <Pressable onPress={() => router.push(`/user/${question.author!.username}`)}>
              <Text style={{ color: theme.textMuted, fontSize: 12 }}>
                @{question.author.username} • {formatRelativeTime(question.created_at)}
              </Text>
            </Pressable>
          )}
        </View>
      </View>

      <Text style={{ color: theme.textPrimary, fontSize: 16, fontWeight: '800' }}>
        {answers.length} Answers
      </Text>

      {answers.map((ans) => (
        <View
          key={ans.id}
          style={{
            backgroundColor: theme.bgSecondary,
            borderColor: ans.is_best_answer ? theme.emerald : theme.border,
            borderWidth: ans.is_best_answer ? 1.5 : 1,
            borderRadius: 14,
            padding: 14,
            gap: 10,
          }}
        >
          {ans.is_best_answer && (
            <Text style={{ color: theme.emerald, fontSize: 12, fontWeight: '800' }}>
              ✓ SELECTED BEST ANSWER (+50 PTS)
            </Text>
          )}
          {ans.author && (
            <Pressable
              onPress={() => router.push(`/user/${ans.author!.username}`)}
              style={{ flexDirection: 'row', gap: 6, flexWrap: 'wrap', alignItems: 'center' }}
            >
              <Text style={{ color: theme.textPrimary, fontWeight: '700', fontSize: 13 }}>
                {ans.author.display_name}
              </Text>
              <MobileRankBadge rank={ans.author.rank_level} />
              <MobileTierBadge tier={ans.author.contribution_tier} />
            </Pressable>
          )}

          <Text style={{ color: theme.textSecondary, fontSize: 14, lineHeight: 21 }}>{ans.body}</Text>

          <MobileAttachmentList attachments={ans.attachments ?? []} theme={theme} />

          <View style={{ flexDirection: 'row', gap: 10, flexWrap: 'wrap' }}>
            <Pressable
              onPress={() => void vote('answer', ans.id, 1)}
              style={{ backgroundColor: theme.bgElevated, paddingHorizontal: 10, paddingVertical: 6, borderRadius: 8 }}
            >
              <Text style={{ color: theme.accent, fontSize: 12, fontWeight: '700' }}>
                ▲ {ans.vote_score}
              </Text>
            </Pressable>
            <Pressable
              onPress={() => void vote('answer', ans.id, -1)}
              style={{ backgroundColor: theme.bgElevated, paddingHorizontal: 10, paddingVertical: 6, borderRadius: 8 }}
            >
              <Text style={{ color: theme.rose, fontSize: 12, fontWeight: '700' }}>▼</Text>
            </Pressable>
            {userId === question.author_id && !ans.is_best_answer && (
              <Pressable
                onPress={() => void selectBest(ans.id)}
                style={{
                  backgroundColor: 'rgba(16,185,129,0.18)',
                  paddingHorizontal: 10,
                  paddingVertical: 6,
                  borderRadius: 8,
                }}
              >
                <Text style={{ color: theme.emerald, fontSize: 12, fontWeight: '700' }}>
                  Select Best Answer
                </Text>
              </Pressable>
            )}
          </View>

          {(ans.comments ?? []).map((c) => (
            <View
              key={c.id}
              style={{
                backgroundColor: theme.bgElevated,
                borderRadius: 8,
                padding: 8,
                gap: 2,
              }}
            >
              <Text style={{ color: theme.textPrimary, fontSize: 11, fontWeight: '700' }}>
                {c.author?.display_name ?? 'Member'}
              </Text>
              <Text style={{ color: theme.textSecondary, fontSize: 12 }}>{c.body}</Text>
            </View>
          ))}

          {userId && (
            <View style={{ flexDirection: 'row', gap: 8 }}>
              <TextInput
                value={commentText[ans.id] ?? ''}
                onChangeText={(txt) => setCommentText((p) => ({ ...p, [ans.id]: txt }))}
                placeholder="Write a comment..."
                placeholderTextColor={theme.textMuted}
                style={{
                  flex: 1,
                  backgroundColor: theme.bgElevated,
                  color: theme.textPrimary,
                  borderRadius: 8,
                  paddingHorizontal: 10,
                  paddingVertical: 7,
                  fontSize: 12,
                }}
              />
              <Pressable
                onPress={() => void submitComment(ans.id)}
                style={{ backgroundColor: theme.accent, borderRadius: 8, paddingHorizontal: 12, justifyContent: 'center' }}
              >
                <Text style={{ color: '#fff', fontSize: 12, fontWeight: '700' }}>Post</Text>
              </Pressable>
            </View>
          )}
        </View>
      ))}

      {question.status !== 'closed' && (
        <View
          style={{
            backgroundColor: theme.bgSecondary,
            borderColor: theme.border,
            borderWidth: 1,
            borderRadius: 14,
            padding: 14,
            gap: 10,
          }}
        >
          <Text style={{ color: theme.textPrimary, fontWeight: '700' }}>
            Submit Your Answer (+2 reputation)
          </Text>
          <TextInput
            value={answerText}
            onChangeText={setAnswerText}
            multiline
            numberOfLines={4}
            textAlignVertical="top"
            placeholder="Share a clear, helpful answer..."
            placeholderTextColor={theme.textMuted}
            style={{
              backgroundColor: theme.bgElevated,
              color: theme.textPrimary,
              borderRadius: 10,
              padding: 12,
              minHeight: 100,
            }}
          />
          <MobileAttachmentPickerBar
            count={answerAttachments.length}
            uploading={uploadingAttachment}
            theme={theme}
            onPickFiles={() => void attachAnswerDocuments()}
            onPickImage={() => void attachAnswerImage()}
          />
          <MobileAttachmentList
            attachments={answerAttachments}
            theme={theme}
            onRemove={(path) =>
              setAnswerAttachments((prev) => prev.filter((item) => item.path !== path))
            }
          />
          <Pressable
            onPress={() => void submitAnswer()}
            disabled={submitting || uploadingAttachment}
            style={{ backgroundColor: theme.accent, borderRadius: 10, paddingVertical: 12, alignItems: 'center' }}
          >
            <Text style={{ color: '#fff', fontWeight: '700' }}>
              {submitting ? 'Submitting...' : 'Submit Answer (+2 pts)'}
            </Text>
          </Pressable>
        </View>
      )}
    </ScrollView>
  );
}
