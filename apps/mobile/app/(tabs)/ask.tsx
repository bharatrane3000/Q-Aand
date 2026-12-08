import React, { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import { useRouter } from 'expo-router';
import * as ImagePicker from 'expo-image-picker';
import { buildQuestionSlug, createQuestionSchema, slugify, type AttachmentMeta, type Category } from '@globalqa/shared';
import { fetchCategories } from '@globalqa/supabase';
import { isMobileSupabaseConfigured, supabase } from '../../src/lib/supabase';
import { useMobileAuth } from '../../src/context/MobileAuthContext';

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

  const pickImage = async () => {
    if (!userId) {
      router.push('/login');
      return;
    }
    const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) return;

    const picked = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      quality: 0.8,
    });
    if (picked.canceled || !picked.assets[0]) return;

    const asset = picked.assets[0];
    const response = await fetch(asset.uri);
    const blob = await response.blob();
    const path = `${userId}/${Date.now()}-mobile.jpg`;
    const { error: upErr } = await supabase.storage
      .from('question-attachments')
      .upload(path, blob, { contentType: asset.mimeType ?? 'image/jpeg' });
    if (upErr) {
      setError(upErr.message);
      return;
    }
    const { data: pub } = supabase.storage.from('question-attachments').getPublicUrl(path);
    setAttachments((prev) => [
      ...prev,
      {
        name: asset.fileName ?? 'image.jpg',
        url: pub.publicUrl,
        path,
        mimeType: asset.mimeType ?? 'image/jpeg',
        size: asset.fileSize ?? 1024,
      },
    ]);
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

      <Pressable
        onPress={() => void pickImage()}
        style={{
          backgroundColor: theme.bgElevated,
          borderColor: theme.border,
          borderWidth: 1,
          borderRadius: 12,
          padding: 12,
          alignItems: 'center',
        }}
      >
        <Text style={{ color: theme.textSecondary, fontSize: 13, fontWeight: '600' }}>
          📎 Attach Image ({attachments.length} attached)
        </Text>
      </Pressable>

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
