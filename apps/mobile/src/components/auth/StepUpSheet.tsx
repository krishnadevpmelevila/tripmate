import { useEffect, useState } from 'react';
import { View } from 'react-native';
import { Button, Sheet, Text } from '@/components/ui';
import { useStepUp } from '@/features/auth/api';
import { ApiError } from '@/lib/api/client';
import { useSession } from '@/lib/auth/session';
import { OtpInput } from './OtpInput';

interface StepUpSheetProps {
  visible: boolean;
  reason: string;
  onVerified: () => void;
  onClose: () => void;
}

/** Re-confirms the user with a code to their phone before a sensitive change. */
export function StepUpSheet({ visible, reason, onVerified, onClose }: StepUpSheetProps) {
  return (
    <Sheet visible={visible} onClose={onClose} title="Confirm it’s you">
      {/* Mounted only while open, so every opening starts fresh and sends a new code. */}
      {visible ? <StepUpBody reason={reason} onVerified={onVerified} /> : null}
    </Sheet>
  );
}

function StepUpBody({ reason, onVerified }: { reason: string; onVerified: () => void }) {
  const phone = useSession((s) => s.user?.phone);
  const { request, verify } = useStepUp();
  const [code, setCode] = useState('');
  const { mutate: sendCode } = request;

  useEffect(() => {
    sendCode();
  }, [sendCode]);

  const submit = (value: string) => verify.mutate(value, { onSuccess: onVerified, onError: () => setCode('') });

  const masked = phone ? `${phone.slice(0, 3)} ••••• ${phone.slice(-4)}` : 'your phone';
  const error =
    verify.error instanceof ApiError ? verify.error.message : request.error instanceof ApiError ? request.error.message : undefined;

  return (
    <View style={{ gap: 16 }}>
      <Text variant="callout" color="textSecondary">
        {reason} Enter the code we sent to {masked}.
      </Text>
      <OtpInput value={code} onChange={setCode} onComplete={submit} error={error} />
      <Button label="Confirm" fullWidth loading={verify.isPending} disabled={code.length !== 6} onPress={() => submit(code)} />
      <Button label="Send a new code" variant="ghost" fullWidth disabled={request.isPending} onPress={() => sendCode()} />
    </View>
  );
}
