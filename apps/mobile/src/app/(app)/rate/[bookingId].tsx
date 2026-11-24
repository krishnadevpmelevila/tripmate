import { RATING_TAGS } from '@tripmate/validation';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Star } from 'lucide-react-native';
import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { Banner, Button, Chip, Screen, ScreenHeader, Text, TextField } from '@/components/ui';
import { useBooking, useRate } from '@/features/mobility/api';
import { memberName } from '@/features/mobility/format';
import { ApiError } from '@/lib/api/client';
import { useTheme } from '@/theme';

const POSITIVE = RATING_TAGS.slice(0, 6);
const NEGATIVE = RATING_TAGS.slice(6);

/** M-L2 — Rate a completed trip. */
export default function RateScreen() {
  const { bookingId } = useLocalSearchParams<{ bookingId: string }>();
  const router = useRouter();
  const { colors } = useTheme();
  const booking = useBooking(bookingId);
  const rate = useRate();
  const [stars, setStars] = useState(0);
  const [tags, setTags] = useState<string[]>([]);
  const [comment, setComment] = useState('');
  const b = booking.data;
  const other = b ? (b.viewerRole === 'PASSENGER' ? b.trip.driver : b.passenger) : null;
  const options = stars >= 4 ? POSITIVE : stars > 0 ? NEGATIVE : [];

  return (
    <Screen scroll>
      <ScreenHeader title="Rate your trip" />
      <View style={{ gap: 18, paddingTop: 8 }}>
        <Text variant="title2">How was your trip{other ? ` with ${memberName(other)}` : ''}?</Text>
        <View style={{ flexDirection: 'row', gap: 8 }} accessibilityRole="adjustable" accessibilityLabel="Rating" accessibilityValue={{ min: 0, max: 5, now: stars }}>
          {[1, 2, 3, 4, 5].map((n) => (
            <Pressable key={n} onPress={() => { setStars(n); setTags([]); }} accessibilityRole="button" accessibilityLabel={`${n} star${n === 1 ? '' : 's'}`} hitSlop={6}>
              <Star size={36} color={n <= stars ? colors.warning : colors.borderStrong} fill={n <= stars ? colors.warning : 'transparent'} />
            </Pressable>
          ))}
        </View>
        {options.length ? (
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            {options.map((t) => (
              <Chip key={t} label={t} selected={tags.includes(t)} onPress={() => setTags(tags.includes(t) ? tags.filter((x) => x !== t) : [...tags, t])} />
            ))}
          </View>
        ) : null}
        <TextField label="Anything else? (optional)" value={comment} onChangeText={setComment} multiline maxLength={500} />
        {rate.error ? <Banner tone="danger" title={rate.error instanceof ApiError ? rate.error.message : 'Couldn’t save your rating'} /> : null}
        <Button
          label="Submit rating"
          fullWidth
          disabled={stars === 0}
          loading={rate.isPending}
          onPress={() => rate.mutate({ bookingId, body: { stars, tags: tags as never, comment: comment.trim() || null } }, { onSuccess: () => router.back() })}
        />
        <Text variant="caption" color="textSecondary" align="center">
          Other members see only the average rating.
        </Text>
      </View>
    </Screen>
  );
}
