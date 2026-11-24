import { useState } from 'react';
import { View } from 'react-native';
import { StepUpSheet } from '@/components/auth/StepUpSheet';
import { Banner, Button, Card, Screen, ScreenHeader, Text } from '@/components/ui';
import { useDeleteAccount } from '@/features/me/api';
import { ApiError } from '@/lib/api/client';

const POINTS = [
  'You’ll be signed out on all devices straight away.',
  'Your profile is hidden from other members.',
  'After 30 days your personal details, saved places and contacts are permanently erased.',
  'Trips and ratings other people took part in are kept, shown as “Deleted user”.',
  'Changed your mind? Sign in within 30 days to keep your account.',
];

/** M-P13 — Delete account, with a 30-day grace period. */
export default function DeleteAccountScreen() {
  const del = useDeleteAccount();
  const [stepUp, setStepUp] = useState(false);
  const run = () =>
    del.mutate(undefined, {
      onError: (err) => {
        if (err instanceof ApiError && err.code === 'STEP_UP_REQUIRED') setStepUp(true);
      },
    });
  const error = del.error instanceof ApiError && del.error.code !== 'STEP_UP_REQUIRED' ? del.error.message : undefined;

  return (
    <Screen scroll>
      <ScreenHeader title="Delete account" />
      <View style={{ gap: 16, paddingTop: 8 }}>
        <Card variant="muted">
          <View style={{ gap: 10 }}>
            {POINTS.map((p) => (
              <Text key={p} variant="callout">
                • {p}
              </Text>
            ))}
          </View>
        </Card>
        {error ? <Banner tone="danger" title={error} /> : null}
        <Button label="Delete my account" variant="danger" fullWidth loading={del.isPending} onPress={run} />
      </View>
      <StepUpSheet
        visible={stepUp}
        reason="Deleting your account can’t be undone after 30 days."
        onClose={() => setStepUp(false)}
        onVerified={() => {
          setStepUp(false);
          run();
        }}
      />
    </Screen>
  );
}
