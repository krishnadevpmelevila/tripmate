import { Redirect, useRouter } from 'expo-router';
import { ArrowLeft } from 'lucide-react-native';
import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { OtpInput } from '@/components/auth/OtpInput';
import { Banner, Button, IconButton, Screen, Text } from '@/components/ui';
import { useRequestOtp, useVerifyOtp } from '@/features/auth/api';
import { ApiError } from '@/lib/api/client';
import { useSignInFlow } from '@/lib/store/sign-in';

/** M-A3 — Code verification. Navigation to onboarding or home follows the session state. */
export default function OtpScreen() {
  const router = useRouter();
  const flow = useSignInFlow();
  const phone = flow.phone ?? '';
  const [code, setCode] = useState('');
  const [wait, setWait] = useState(flow.resendAfter);
  const verify = useVerifyOtp();
  const resend = useRequestOtp();

  useEffect(() => {
    if (wait <= 0) return;
    const t = setTimeout(() => setWait((w) => w - 1), 1000);
    return () => clearTimeout(t);
  }, [wait]);

  if (!flow.phone) return <Redirect href="/phone" />;

  const submit = (value: string) => verify.mutate({ phone, otp: value }, { onError: () => setCode('') });
  const error = verify.error instanceof ApiError ? verify.error.message : verify.error ? 'Something went wrong. Please try again.' : undefined;

  return (
    <Screen>
      <IconButton icon={ArrowLeft} accessibilityLabel="Back" variant="ghost" onPress={() => router.back()} />
      <View style={styles.body}>
        <Text variant="title1" accessibilityRole="header">
          Enter the code
        </Text>
        <Text variant="body" color="textSecondary">
          Sent by SMS to {phone.replace(/^(\+\d{2})(\d{5})(\d{5})$/, '$1 $2 $3')}.
        </Text>
        <OtpInput value={code} onChange={setCode} onComplete={submit} error={error} />
        {verify.data?.deletionCancelled ? (
          <Banner tone="success" title="Welcome back" message="Your account deletion has been cancelled." />
        ) : null}
        <Button
          label={wait > 0 ? `Resend code in ${wait}s` : 'Resend code'}
          variant="ghost"
          disabled={wait > 0 || resend.isPending}
          onPress={() =>
            resend.mutate(phone, {
              onSuccess: (r) => {
                setWait(r.resendAfterSeconds);
                verify.reset();
              },
            })
          }
        />
        {resend.error instanceof ApiError ? <Banner tone="warning" title={resend.error.message} /> : null}
      </View>
      <View style={styles.footer}>
        <Button label="Verify" fullWidth loading={verify.isPending} disabled={code.length !== 6} onPress={() => submit(code)} />
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  body: { flex: 1, gap: 16, paddingTop: 8 },
  footer: { paddingBottom: 12 },
});
