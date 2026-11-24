import { emailAddress } from '@tripmate/validation';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';
import { OtpInput } from '@/components/auth/OtpInput';
import { StepUpSheet } from '@/components/auth/StepUpSheet';
import { Banner, Button, Screen, ScreenHeader, Text, TextField } from '@/components/ui';
import { useEmailChange, useMe } from '@/features/me/api';
import { ApiError } from '@/lib/api/client';

/** Add or change the account email (used for account recovery). */
export default function EmailScreen() {
  const router = useRouter();
  const me = useMe().data;
  const { request, verify } = useEmailChange();
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [error, setError] = useState<string>();
  const [stepUp, setStepUp] = useState(false);
  const sent = request.isSuccess;

  const send = () => {
    const parsed = emailAddress.safeParse(email);
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message);
      return;
    }
    request.mutate(parsed.data, {
      onError: (err) => {
        if (err instanceof ApiError && err.code === 'STEP_UP_REQUIRED') setStepUp(true);
        else setError(err instanceof ApiError ? err.message : 'Couldn’t send the code');
      },
    });
  };

  return (
    <Screen scroll>
      <ScreenHeader title="Email" />
      <View style={{ gap: 16, paddingTop: 8 }}>
        <Text variant="callout" color="textSecondary">
          If you ever lose access to your phone number, you can recover your account with this email. We don’t send marketing.
        </Text>
        {me?.email ? <Banner tone={me.emailVerified ? 'success' : 'warning'} title={`Current: ${me.email}`} message={me.emailVerified ? 'Verified' : 'Not verified'} /> : null}
        {!sent ? (
          <>
            <TextField
              label={me?.email ? 'New email' : 'Email'}
              value={email}
              onChangeText={(t) => {
                setEmail(t);
                setError(undefined);
              }}
              keyboardType="email-address"
              autoCapitalize="none"
              autoComplete="email"
              error={error}
            />
            <Button label="Send verification code" fullWidth loading={request.isPending} onPress={send} />
          </>
        ) : (
          <>
            <Text variant="body">Enter the code we emailed to {email.trim().toLowerCase()}.</Text>
            <OtpInput
              value={code}
              onChange={setCode}
              onComplete={(c) => verify.mutate(c, { onSuccess: () => router.back(), onError: () => setCode('') })}
              error={verify.error instanceof ApiError ? verify.error.message : undefined}
            />
            <Button label="Verify" fullWidth disabled={code.length !== 6} loading={verify.isPending} onPress={() => verify.mutate(code, { onSuccess: () => router.back() })} />
          </>
        )}
      </View>
      <StepUpSheet
        visible={stepUp}
        reason="Your email can be used to recover your account."
        onClose={() => setStepUp(false)}
        onVerified={() => {
          setStepUp(false);
          send();
        }}
      />
    </Screen>
  );
}
