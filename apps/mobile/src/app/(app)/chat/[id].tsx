import { QUICK_REPLIES } from '@tripmate/validation';
import { useLocalSearchParams } from 'expo-router';
import { Send } from 'lucide-react-native';
import { useEffect, useRef, useState } from 'react';
import { FlatList, ScrollView, TextInput, View } from 'react-native';
import { Banner, Chip, ErrorState, IconButton, Screen, ScreenHeader, Skeleton, Text } from '@/components/ui';
import { useMessages, useSendMessage } from '@/features/mobility/api';
import { ApiError } from '@/lib/api/client';
import { useSession } from '@/lib/auth/session';
import { useConversationLive } from '@/lib/realtime';
import { textStyle, useTheme } from '@/theme';

/** M-M1 — Chat for a booking. Phone numbers and emails are hidden automatically. */
export default function ChatScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { colors, radius } = useTheme();
  const me = useSession((s) => s.user?.id);
  const messages = useMessages(id);
  const send = useSendMessage(id);
  const [text, setText] = useState('');
  const list = useRef<FlatList>(null);
  useConversationLive(id);
  useEffect(() => {
    if (messages.data?.length) setTimeout(() => list.current?.scrollToEnd({ animated: false }), 0);
  }, [messages.data?.length]);

  const submit = () => {
    const body = text.trim();
    if (!body) return;
    send.mutate({ kind: 'TEXT', body }, { onSuccess: () => setText('') });
  };

  return (
    <Screen padded={false} edges={['top', 'bottom']}>
      <View style={{ paddingHorizontal: 16 }}>
        <ScreenHeader title="Messages" />
      </View>
      <View style={{ flex: 1 }}>
        {messages.isPending ? (
          <View style={{ padding: 16 }}>
            <Skeleton height={40} />
          </View>
        ) : messages.isError ? (
          <ErrorState title="Couldn’t load messages" message={messages.error.message} action={{ label: 'Try again', onPress: () => void messages.refetch() }} />
        ) : (
          <FlatList
            ref={list}
            data={messages.data}
            keyExtractor={(m) => m.id}
            contentContainerStyle={{ padding: 16, gap: 8 }}
            ListEmptyComponent={
              <Text variant="callout" color="textSecondary" align="center">
                Say hello or use a quick reply. Keep conversations about the trip.
              </Text>
            }
            renderItem={({ item }) =>
              item.kind === 'SYSTEM' ? (
                <Text variant="caption" color="textSecondary" align="center">
                  {item.body}
                </Text>
              ) : (
                <View
                  style={{
                    alignSelf: item.senderId === me ? 'flex-end' : 'flex-start',
                    maxWidth: '80%',
                    backgroundColor: item.senderId === me ? colors.primary : colors.surfaceMuted,
                    borderRadius: radius.lg,
                    paddingHorizontal: 12,
                    paddingVertical: 8,
                  }}
                >
                  <Text variant="callout" style={{ color: item.senderId === me ? colors.onPrimary : colors.textPrimary }}>
                    {item.body}
                  </Text>
                </View>
              )
            }
          />
        )}
        {send.error ? (
          <View style={{ paddingHorizontal: 16 }}>
            <Banner tone="danger" title={send.error instanceof ApiError ? send.error.message : 'Message not sent'} />
          </View>
        ) : null}
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, paddingHorizontal: 16, paddingVertical: 8 }} style={{ flexGrow: 0 }}>
          {QUICK_REPLIES.map((q) => (
            <Chip key={q} label={q} onPress={() => send.mutate({ kind: 'QUICK_REPLY', body: q })} />
          ))}
        </ScrollView>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, padding: 12, borderTopWidth: 1, borderTopColor: colors.border }}>
          <TextInput
            value={text}
            onChangeText={setText}
            placeholder="Message"
            placeholderTextColor={colors.textTertiary}
            accessibilityLabel="Message"
            maxLength={1000}
            multiline
            style={[textStyle('body'), { flex: 1, color: colors.textPrimary, backgroundColor: colors.surfaceMuted, borderRadius: radius.lg, paddingHorizontal: 14, paddingVertical: 10, maxHeight: 120 }]}
          />
          <IconButton icon={Send} variant="primary" accessibilityLabel="Send" disabled={!text.trim() || send.isPending} onPress={submit} />
        </View>
      </View>
    </Screen>
  );
}
