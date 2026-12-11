import React from 'react';
import { ActivityIndicator, Alert, Linking, Pressable, Text, View } from 'react-native';
import { formatFileSize, type AttachmentMeta } from '@globalqa/shared';
import type { ThemePalette } from '../context/MobileAuthContext';
import {
  getFileExtensionBadge,
  MAX_ATTACHMENTS_PER_POST,
  resolveAttachmentUrl,
} from '../lib/attachments';

export function MobileAttachmentList({
  attachments,
  theme,
  onRemove,
}: {
  attachments: AttachmentMeta[];
  theme: ThemePalette;
  onRemove?: (path: string) => void;
}) {
  if (!attachments || attachments.length === 0) return null;

  const openAttachment = async (att: AttachmentMeta) => {
    const url = resolveAttachmentUrl(att.url);
    try {
      const supported = await Linking.canOpenURL(url);
      if (supported) {
        await Linking.openURL(url);
      } else {
        Alert.alert('Download Link', `${att.name}\n${url}`);
      }
    } catch {
      Alert.alert('Open Failed', 'Unable to open this attachment URL on this device.');
    }
  };

  return (
    <View style={{ gap: 8 }}>
      {attachments.map((att) => (
        <View
          key={att.path || att.url || att.name}
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: 'space-between',
            backgroundColor: theme.bgElevated,
            borderColor: theme.border,
            borderWidth: 1,
            borderRadius: 10,
            paddingHorizontal: 10,
            paddingVertical: 8,
            gap: 10,
          }}
        >
          <Pressable
            onPress={() => void openAttachment(att)}
            style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: 10 }}
          >
            <View
              style={{
                backgroundColor: 'rgba(99,102,241,0.18)',
                borderRadius: 6,
                paddingHorizontal: 7,
                paddingVertical: 4,
              }}
            >
              <Text style={{ color: theme.accent, fontSize: 10, fontWeight: '800' }}>
                {getFileExtensionBadge(att.name)}
              </Text>
            </View>
            <View style={{ flex: 1 }}>
              <Text
                numberOfLines={1}
                style={{ color: theme.textPrimary, fontSize: 12, fontWeight: '600' }}
              >
                {att.name}
              </Text>
              <Text style={{ color: theme.textMuted, fontSize: 11 }}>
                {formatFileSize(att.size)} • Tap to download
              </Text>
            </View>
          </Pressable>

          {onRemove && (
            <Pressable
              onPress={() => onRemove(att.path)}
              style={{
                paddingHorizontal: 8,
                paddingVertical: 4,
                borderRadius: 6,
                backgroundColor: 'rgba(244,63,94,0.15)',
              }}
            >
              <Text style={{ color: theme.rose, fontSize: 11, fontWeight: '700' }}>Remove</Text>
            </Pressable>
          )}
        </View>
      ))}
    </View>
  );
}

export function MobileAttachmentPickerBar({
  count,
  maxCount = MAX_ATTACHMENTS_PER_POST,
  uploading,
  theme,
  onPickFiles,
  onPickImage,
}: {
  count: number;
  maxCount?: number;
  uploading: boolean;
  theme: ThemePalette;
  onPickFiles: () => void;
  onPickImage: () => void;
}) {
  return (
    <View style={{ gap: 6 }}>
      <View style={{ flexDirection: 'row', gap: 8 }}>
        <Pressable
          onPress={onPickFiles}
          disabled={uploading || count >= maxCount}
          style={{
            flex: 1,
            backgroundColor: theme.bgElevated,
            borderColor: theme.border,
            borderWidth: 1,
            borderRadius: 10,
            paddingVertical: 11,
            paddingHorizontal: 10,
            alignItems: 'center',
            opacity: uploading || count >= maxCount ? 0.6 : 1,
          }}
        >
          {uploading ? (
            <ActivityIndicator size="small" color={theme.accent} />
          ) : (
            <Text style={{ color: theme.textPrimary, fontSize: 12, fontWeight: '700' }}>
              📎 Attach Any File
            </Text>
          )}
        </Pressable>

        <Pressable
          onPress={onPickImage}
          disabled={uploading || count >= maxCount}
          style={{
            backgroundColor: theme.bgElevated,
            borderColor: theme.border,
            borderWidth: 1,
            borderRadius: 10,
            paddingVertical: 11,
            paddingHorizontal: 12,
            alignItems: 'center',
            opacity: uploading || count >= maxCount ? 0.6 : 1,
          }}
        >
          <Text style={{ color: theme.textSecondary, fontSize: 12, fontWeight: '700' }}>
            🖼️ Image
          </Text>
        </Pressable>
      </View>

      <Text style={{ color: theme.textMuted, fontSize: 11 }}>
        Supports APK, PDF, PPT, Word, Software (.exe/.msi), ZIP folders, archives & media up to
        50MB/file ({count}/{maxCount} attached)
      </Text>
    </View>
  );
}
