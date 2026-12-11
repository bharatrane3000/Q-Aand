import React, { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import { useRouter } from 'expo-router';
import { buildQuestionSlug, createQuestionSchema, slugify, type AttachmentMeta, type Category } from '@globalqa/shared';
import { fetchCategories } from '@globalqa/supabase';
import { isMobileSupabaseConfigured, supabase } from '../../src/lib/supabase';
import { useMobileAuth } from '../../src/context/MobileAuthContext';
import {
  MobileAttachmentList,
  MobileAttachmentPickerBar,
} from '../../src/components/MobileAttachments';
import { pickAndUploadDocuments, pickAndUploadImage } from '../../src/lib/attachments';

export default function MobileAskScreen() {
  const router = useRouter();
  const { userId, profile, theme } = useMobileAuth();
  const [categories, setCategories] = useState<Category[]>([]);
  const [categoryId, setCategoryId] = useState('');
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [tagsRaw, setTagsRaw] = useState('');
  const [attachments, setAttachments] = useState<AttachmentMeta[]>([]);
  const [similar, setSimilar] = useState<Array<{ id: string; title: string }>>([]);
  const [uploadingAttachment, setUploadingAttachment] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!isMobileSupabaseConfigured()) return;
    void fetchCategories(supabase).then((list) => {
      setCategories(list);
      if (list[0]) setCategoryId(list[0].id);
    });
  }, []);

  useEffect(() => {
    if (title.trim().length < 5 || !isMobileSupabaseConfigured()) {
      setSimilar([]);
      return;
    }
    const timer = setTimeout(() => {
      void supabase
        .rpc('suggest_similar_questions', { p_title: title.trim(), p_limit: 4 })
        .then(({ data }) => setSimilar((data ?? []) as Array<{ id: string; title: string }>));
    }, 400);
    return () => clearTimeout(timer);
  }, [title]);

  const attachDocuments = async () => {
    if (!userId) {
      router.push('/login');
      return;
    }
    setUploadingAttachment(true);
    setError('');
    try {
      const { uploaded, errors } = await pickAndUploadDocuments({
        userId,
        bucket: 'question-attachments',
        currentCount: attachments.length,
      });
      if (uploaded.length > 0) {
        setAttachments((prev) => [...prev, ...uploaded]);
      }
      if (errors.length > 0) {
        setError(errors[0] ?? 'Attachment upload error.');
      }
    } finally {
      setUploadingAttachment(false);
    }
  };

  const attachImage = async () => {
    if (!userId) {
      router.push('/login');
      return;
    }
    setUploadingAttachment(true);
    setError('');
    try {
      const { uploaded, error: imgErr } = await pickAndUploadImage({
        userId,
        bucket: 'question-attachments',
        currentCount: attachments.length,
      });
      if (uploaded) {
        setAttachments((prev) => [...prev, uploaded]);
      }
      if (imgErr) {
        setError(imgErr);
      }
    } finally {
      setUploadingAttachment(false);
    }
  };

  const handlePublish = async () => {
    setError('');
    if (!userId) {
      router.push('/login');
      return;
    }

    const tags = tagsRaw
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean)
      .slice(0, 5);

    const parsed = createQuestionSchema.safeParse({
      title,
      body,
      category_id: categoryId,
      tags,
      attachments,
      language_code: profile?.preferred_language ?? 'en',
    });

    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? 'Please fill out all required fields.');
      return;
    }

    setSubmitting(true);
    try {
      const { data: created, error: qErr } = await supabase
        .from('questions')
        .insert({
          author_id: userId,
          category_id: parsed.data.category_id,
          title: parsed.data.title,
          slug: buildQuestionSlug(parsed.data.title),
          body: parsed.data.body,
          attachments: parsed.data.attachments,
          language_code: parsed.data.language_code,
        })
        .select()
        .single();

      if (qErr || !created) {
        setError(qErr?.message ?? 'Failed to publish question');
        return;
      }

      for (const rawTag of parsed.data.tags) {
        const tagSlug = slugify(rawTag);
        if (!tagSlug) continue;
        let { data: tagRow } = await supabase
          .from('tags')
          .select('id')
          .eq('slug', tagSlug)
          .maybeSingle();
        if (!tagRow) {
          const { data: ins } = await supabase
            .from('tags')
            .insert({ name: rawTag, slug: tagSlug })
            .select('id')
            .maybeSingle();
          tagRow = ins;
        }
        if (tagRow) {
          await supabase
            .from('question_tags')
            .insert({ question_id: created.id, tag_id: tagRow.id });
        }
      }

      setTitle('');
      setBody('');
      setTagsRaw('');
      setAttachments([]);
      router.push(`/question/${created.id}`);
    } finally {
      setSubmitting(false);
    }
  };

  if (!userId) {
    return (
      <View style={{ flex: 1, justifyContent: 'center', alignItems: 'center', padding: 24, gap: 14 }}>
        <Text style={{ color: theme.textPrimary, fontSize: 18, fontWeight: '700' }}>
          Sign in to ask a question
        </Text>
        <Pressable
          onPress={() => router.push('/login')}
          style={{ backgroundColor: theme.accent, paddingHorizontal: 22, paddingVertical: 12, borderRadius: 12 }}
        >
          <Text style={{ color: '#fff', fontWeight: '700' }}>Sign In</Text>
        </Pressable>
      </View>
    );
  }

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: theme.bgPrimary }}
      contentContainerStyle={{ padding: 16, gap: 14 }}
    >
      <Text style={{ color: theme.textPrimary, fontSize: 20, fontWeight: '800' }}>
        Ask a Question
      </Text>

      <TextInput
        value={title}
        onChangeText={setTitle}
        placeholder="Clear question title (10+ characters)"
        placeholderTextColor={theme.textMuted}
        style={{
          backgroundColor: theme.bgSecondary,
          color: theme.textPrimary,
          borderColor: theme.border,
          borderWidth: 1,
          borderRadius: 12,
          padding: 13,
        }}
      />

      {similar.length > 0 && (
        <View
          style={{
            backgroundColor: 'rgba(245,158,11,0.1)',
            borderColor: 'rgba(245,158,11,0.35)',
            borderWidth: 1,
            borderRadius: 12,
            padding: 12,
            gap: 6,
          }}
        >
          <Text style={{ color: theme.amber, fontSize: 12, fontWeight: '700' }}>
            Similar questions found:
          </Text>
          {similar.map((s) => (
            <Pressable key={s.id} onPress={() => router.push(`/question/${s.id}`)}>
              <Text style={{ color: '#818cf8', fontSize: 12 }}>• {s.title}</Text>
            </Pressable>
          ))}
        </View>
      )}

      <Text style={{ color: theme.textSecondary, fontSize: 12, fontWeight: '700' }}>Category</Text>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
        {categories.map((cat) => (
          <Pressable
            key={cat.id}
            onPress={() => setCategoryId(cat.id)}
            style={{
              backgroundColor: categoryId === cat.id ? theme.accent : theme.bgSecondary,
              borderColor: theme.border,
              borderWidth: 1,
              borderRadius: 999,
              paddingHorizontal: 12,
              paddingVertical: 7,
            }}
          >
            <Text style={{ color: categoryId === cat.id ? '#fff' : theme.textSecondary, fontSize: 12 }}>
              {cat.name}
            </Text>
          </Pressable>
        ))}
      </ScrollView>

      <TextInput
        value={body}
        onChangeText={setBody}
        multiline
        numberOfLines={6}
        textAlignVertical="top"
        placeholder="Describe your question or problem in detail (20+ characters)..."
        placeholderTextColor={theme.textMuted}
        style={{
          backgroundColor: theme.bgSecondary,
          color: theme.textPrimary,
          borderColor: theme.border,
          borderWidth: 1,
          borderRadius: 12,
          padding: 13,
          minHeight: 140,
        }}
      />

      <TextInput
        value={tagsRaw}
        onChangeText={setTagsRaw}
        placeholder="Tags (comma-separated, e.g. react-native, expo)"
        placeholderTextColor={theme.textMuted}
        style={{
          backgroundColor: theme.bgSecondary,
          color: theme.textPrimary,
          borderColor: theme.border,
          borderWidth: 1,
          borderRadius: 12,
          padding: 13,
        }}
      />

      <MobileAttachmentPickerBar
        count={attachments.length}
        uploading={uploadingAttachment}
        theme={theme}
        onPickFiles={() => void attachDocuments()}
        onPickImage={() => void attachImage()}
      />

      <MobileAttachmentList
        attachments={attachments}
        theme={theme}
        onRemove={(path) => setAttachments((prev) => prev.filter((item) => item.path !== path))}
      />

      {error ? <Text style={{ color: theme.rose, fontSize: 13 }}>{error}</Text> : null}

      <Pressable
        onPress={() => void handlePublish()}
        disabled={submitting}
        style={{
          backgroundColor: theme.accent,
          borderRadius: 12,
          paddingVertical: 14,
          alignItems: 'center',
        }}
      >
        {submitting ? (
          <ActivityIndicator color="#fff" />
        ) : (
          <Text style={{ color: '#fff', fontWeight: '700', fontSize: 15 }}>Publish Question</Text>
        )}
      </Pressable>
    </ScrollView>
  );
}
