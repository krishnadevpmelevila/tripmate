import { normaliseIndianPhone, phoneE164 } from '@tripmate/validation';
import { useRouter } from 'expo-router';
import { ArrowLeft, Phone } from 'lucide-react-native';
import { useState } from 'react';
import { KeyboardAvoidingView, Platform, StyleSheet, View } from 'react-native';
import { Button, IconButton, Screen, Text, TextField } from '@/components/ui';
import { useRequestOtp } from '@/features/auth/api';
import { ApiError } from '@/lib/api/client';
import { useSignInFlow } from '@/lib/store/sign-in';

/** M-A2 — Phone entry. */
export default function PhoneScreen() {
  const router = useRouter();
  const [input, setInput] = useState('');
  const [error, setError] = useState<string>();
  const requestOtp = useRequestOtp();
  const setFlow = useSignInFlow((s) => s.set);

  const submit = () => {
    const parsed = phoneE164.safeParse(normaliseIndianPhone(input));
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message);
      return;
    }
    requestOtp.mutate(parsed.data, {
      onSuccess: (res) => {
        setFlow(parsed.data, res.resendAfterSeconds);
        router.push('/otp');
      },
      onError: (err) => setError(err instanceof ApiError ? err.message : 'Something went wrong. Please try again.'),
    });
  };

  return (
    <Screen>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <IconButton icon={ArrowLeft} accessibilityLabel="Back" variant="ghost" onPress={() => router.back()} />
        <View style={styles.body}>
          <Text variant="title1" accessibilityRole="header">
            What’s your number?
          </Text>
          <Text variant="body" color="textSecondary">
            We’ll text you a code to confirm it’s you. Your number is never shown to other members.
          </Text>
          <TextField
            label="Mobile number"
            prefix="+91"
            icon={Phone}
            value={input}
            onChangeText={(t) => {
              setInput(t);
              setError(undefined);
            }}
            keyboardType="phone-pad"
            textContentType="telephoneNumber"
            autoComplete="tel"
            placeholder="98765 43210"
            maxLength={16}
            autoFocus
            error={error}
            onSubmitEditing={submit}
            returnKeyType="next"
          />
        </View>
        <View style={styles.footer}>
          <Button label="Send code" fullWidth loading={requestOtp.isPending} disabled={input.replace(/\D/g, '').length < 10} onPress={submit} />
          <Text variant="caption" color="textSecondary" align="center">
            By continuing you agree to TripMate’s Terms and Privacy Policy.
          </Text>
        </View>
      </KeyboardAvoidingView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  body: { flex: 1, gap: 14, paddingTop: 8 },
  footer: { gap: 12, paddingBottom: 12 },
});
