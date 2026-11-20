import { useRouter } from 'expo-router';
import { MapPinOff } from 'lucide-react-native';
import { View } from 'react-native';
import { ErrorState, Screen } from '@/components/ui';

export default function NotFoundScreen() {
  const router = useRouter();
  return (
    <Screen>
      <View style={{ flex: 1, justifyContent: 'center' }}>
        <ErrorState
          icon={MapPinOff}
          title="This page doesn't exist"
          message="The link may be broken or the page may have moved."
          action={{ label: 'Go home', onPress: () => router.replace('/') }}
        />
      </View>
    </Screen>
  );
}
