import { Tabs } from 'expo-router';
import { Home, Route, UserRound } from 'lucide-react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useAccountEvents } from '@/lib/realtime';
import { fontFamilyByWeight, useTheme } from '@/theme';

export default function TabsLayout() {
  const { colors } = useTheme();
  // Android draws edge-to-edge, so the bar must grow by the gesture/3-button nav inset.
  const { bottom } = useSafeAreaInsets();
  useAccountEvents();
  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: colors.primary,
        tabBarInactiveTintColor: colors.textTertiary,
        tabBarStyle: { backgroundColor: colors.surface, borderTopColor: colors.border, height: 64 + bottom, paddingBottom: 10 + bottom, paddingTop: 6 },
        tabBarLabelStyle: { fontFamily: fontFamilyByWeight['500'], fontSize: 11 },
      }}
    >
      <Tabs.Screen name="index" options={{ title: 'Home', tabBarIcon: ({ color }) => <Home size={22} color={color} /> }} />
      <Tabs.Screen name="trips" options={{ title: 'Trips', tabBarIcon: ({ color }) => <Route size={22} color={color} /> }} />
      <Tabs.Screen name="account" options={{ title: 'Account', tabBarIcon: ({ color }) => <UserRound size={22} color={color} /> }} />
    </Tabs>
  );
}
