import { MapPin } from 'lucide-react-native';
import { View } from 'react-native';
import { Button, Sheet, Text } from '@/components/ui';
import { useTheme } from '@/theme';

/** M-A7 — explains why before the system location prompt. The app works without location. */
export function LocationPrimer({ visible, reason, onContinue, onClose }: { visible: boolean; reason: string; onContinue: () => void; onClose: () => void }) {
  const { colors, radius } = useTheme();
  return (
    <Sheet visible={visible} onClose={onClose} title="Use your location?">
      <View style={{ gap: 14 }}>
        <View style={{ width: 48, height: 48, borderRadius: radius.md, backgroundColor: colors.accentSubtle, alignItems: 'center', justifyContent: 'center' }}>
          <MapPin size={22} color={colors.textPrimary} />
        </View>
        <Text variant="callout" color="textSecondary">
          {reason} We only use it while the app is open, and other members never see your exact location unless you’re driving a trip they’re on.
        </Text>
        <Button label="Continue" fullWidth onPress={onContinue} />
        <Button label="Not now" variant="ghost" fullWidth onPress={onClose} />
      </View>
    </Sheet>
  );
}
