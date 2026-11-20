import {
  bookingStatusPresentation,
  typography,
  verificationStatusPresentation,
  type TypographyVariant,
} from '@tripmate/ui';
import { normaliseIndianPhone, phoneE164 } from '@tripmate/validation';
import { Redirect, useRouter } from 'expo-router';
import {
  ArrowLeft,
  Briefcase,
  Car,
  GraduationCap,
  Home,
  Navigation,
  Phone,
  Plus,
  Search,
  ShieldCheck,
  Sparkles,
} from 'lucide-react-native';
import { useState, type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import {
  Avatar,
  Banner,
  Button,
  Card,
  Chip,
  Dialog,
  Divider,
  EmptyState,
  ErrorState,
  IconButton,
  ListRow,
  Screen,
  SegmentedControl,
  Sheet,
  Skeleton,
  StatusBadge,
  Text,
  TextField,
} from '@/components/ui';
import { useAppearance, type AppearanceMode } from '@/lib/store/appearance';
import { useTheme } from '@/theme';

/** Development-only gallery of TripMate's design system (screen M-Z2). */
export default function DesignSystemScreen() {
  if (!__DEV__) return <Redirect href="/" />;
  return <Gallery />;
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <View style={styles.section}>
      <Text variant="overline" color="textSecondary">
        {title}
      </Text>
      {children}
    </View>
  );
}

const SWATCHES = [
  'primary',
  'accent',
  'textPrimary',
  'textSecondary',
  'surfaceMuted',
  'border',
  'success',
  'warning',
  'danger',
] as const;

function Gallery() {
  const router = useRouter();
  const { colors, radius } = useTheme();
  const { mode, setMode } = useAppearance();
  const [vehicle, setVehicle] = useState<'any' | 'car' | 'bike'>('any');
  const [place, setPlace] = useState('home');
  const [phone, setPhone] = useState('');
  const [phoneError, setPhoneError] = useState<string>();
  const [sheetOpen, setSheetOpen] = useState(false);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [loading, setLoading] = useState(false);

  const validatePhone = () => {
    const result = phoneE164.safeParse(normaliseIndianPhone(phone));
    setPhoneError(result.success ? undefined : result.error.issues[0]?.message);
  };

  return (
    <Screen scroll>
      <View style={styles.topbar}>
        <IconButton
          icon={ArrowLeft}
          accessibilityLabel="Back"
          variant="ghost"
          onPress={() => router.back()}
        />
        <Text variant="title2" accessibilityRole="header">
          Design system
        </Text>
      </View>

      <Section title="Appearance">
        <SegmentedControl<AppearanceMode>
          accessibilityLabel="Appearance"
          value={mode}
          onChange={setMode}
          options={[
            { value: 'system', label: 'System' },
            { value: 'light', label: 'Light' },
            { value: 'dark', label: 'Dark' },
          ]}
        />
      </Section>

      <Section title="Colour">
        <View style={styles.swatches}>
          {SWATCHES.map((k) => (
            <View key={k} style={styles.swatch}>
              <View
                style={[
                  styles.swatchChip,
                  {
                    backgroundColor: colors[k],
                    borderRadius: radius.sm,
                    borderColor: colors.border,
                  },
                ]}
              />
              <Text variant="caption" color="textSecondary" numberOfLines={1} adjustsFontSizeToFit>
                {k}
              </Text>
            </View>
          ))}
        </View>
      </Section>

      <Section title="Typography">
        {(Object.keys(typography) as TypographyVariant[]).map((v) => (
          <Text key={v} variant={v} numberOfLines={1}>
            {v} · Aluva → Infopark
          </Text>
        ))}
      </Section>

      <Section title="Buttons">
        <Button label="Find a ride" icon={Search} fullWidth />
        <Button label="Offer a ride" icon={Car} variant="accent" fullWidth />
        <View style={styles.row}>
          <Button label="Secondary" variant="secondary" size="md" />
          <Button label="Ghost" variant="ghost" size="md" />
          <Button label="Small" size="sm" icon={Plus} />
        </View>
        <View style={styles.row}>
          <Button
            label="Loading"
            size="md"
            loading={loading}
            onPress={() => {
              setLoading(true);
              setTimeout(() => setLoading(false), 1500);
            }}
          />
          <Button label="Disabled" size="md" disabled />
          <Button
            label="Cancel trip"
            variant="danger"
            size="md"
            onPress={() => setDialogOpen(true)}
          />
        </View>
        <View style={styles.row}>
          <IconButton icon={Navigation} accessibilityLabel="Recenter map" />
          <IconButton icon={Plus} accessibilityLabel="Add" variant="primary" />
          <IconButton icon={ShieldCheck} accessibilityLabel="Safety" variant="ghost" />
        </View>
      </Section>

      <Section title="Inputs">
        <TextField
          label="Mobile number"
          prefix="+91"
          icon={Phone}
          keyboardType="phone-pad"
          placeholder="98765 43210"
          value={phone}
          onChangeText={(t) => {
            setPhone(t);
            setPhoneError(undefined);
          }}
          onBlur={validatePhone}
          error={phoneError}
          helper="We'll send a one-time code to verify it's you."
        />
        <TextField label="Pickup point" icon={Search} placeholder="Search a place" />
        <TextField label="Disabled" value="Infopark Phase 1" editable={false} />
        <SegmentedControl
          accessibilityLabel="Vehicle"
          value={vehicle}
          onChange={setVehicle}
          options={[
            { value: 'any', label: 'Any' },
            { value: 'car', label: 'Car' },
            { value: 'bike', label: 'Bike' },
          ]}
        />
      </Section>

      <Section title="Chips & status">
        <View style={styles.wrap}>
          <Chip
            label="Home"
            icon={Home}
            selected={place === 'home'}
            onPress={() => setPlace('home')}
          />
          <Chip
            label="Office"
            icon={Briefcase}
            selected={place === 'office'}
            onPress={() => setPlace('office')}
          />
          <Chip
            label="College"
            icon={GraduationCap}
            selected={place === 'college'}
            onPress={() => setPlace('college')}
          />
        </View>
        <View style={styles.wrap}>
          <Chip label="Similar route" tone="brand" icon={Sparkles} />
          <Chip label="Pickup 250 m away" tone="brand" />
          <Chip label="Return ride available" tone="brand" />
        </View>
        <View style={styles.wrap}>
          {Object.entries(bookingStatusPresentation).map(([k, p]) => (
            <StatusBadge key={k} label={p.label} tone={p.tone} />
          ))}
        </View>
        <View style={styles.wrap}>
          {Object.entries(verificationStatusPresentation).map(([k, p]) => (
            <StatusBadge key={k} label={p.label} tone={p.tone} />
          ))}
        </View>
      </Section>

      <Section title="Cards & lists">
        <Card variant="elevated">
          <View style={styles.driver}>
            <Avatar name="Rahul Menon" size={48} verified />
            <View style={{ flex: 1, gap: 2 }}>
              <Text variant="bodyStrong">Rahul M.</Text>
              <Text variant="footnote" color="textSecondary">
                4.9 ★ · 128 trips · Swift, white
              </Text>
            </View>
            <StatusBadge label="92% match" tone="brand" />
          </View>
        </Card>
        <Card padding={0}>
          <ListRow icon={Home} title="Home" subtitle="Aluva" onPress={() => setSheetOpen(true)} />
          <Divider inset={64} />
          <ListRow
            icon={Briefcase}
            title="Office"
            subtitle="Infopark, Kakkanad"
            onPress={() => setSheetOpen(true)}
          />
        </Card>
        <Card variant="muted">
          <Text variant="callout" color="textSecondary">
            Muted card for secondary information such as contribution breakdowns.
          </Text>
        </Card>
      </Section>

      <Section title="Feedback">
        <Banner
          tone="info"
          title="Return ride pending"
          message="Your outbound ride is confirmed. We're still looking for a 6:00 PM return."
        />
        <Banner tone="success" title="Both legs confirmed" />
        <Banner tone="warning" title="Driver running 5 minutes late" />
        <Banner
          tone="danger"
          title="Your driver cancelled"
          message="We found 2 alternatives on your route."
        />
      </Section>

      <Section title="States">
        <Card>
          <View style={{ gap: 10 }}>
            <Skeleton height={20} width="70%" />
            <Skeleton height={14} width="45%" />
            <Skeleton height={44} />
          </View>
        </Card>
        <Card padding={0}>
          <EmptyState title="No rides yet" message="Rides you book or offer will appear here." />
        </Card>
        <Card padding={0}>
          <ErrorState
            title="Couldn't load rides"
            message="Check your connection and try again."
            action={{ label: 'Try again', onPress: () => {} }}
          />
        </Card>
      </Section>

      <Sheet visible={sheetOpen} onClose={() => setSheetOpen(false)} title="Saved place">
        <Text variant="callout" color="textSecondary">
          Bottom sheets hold short, focused tasks. Only you can see the exact location of saved
          places.
        </Text>
        <View style={{ height: 16 }} />
        <Button label="Done" fullWidth onPress={() => setSheetOpen(false)} />
      </Sheet>

      <Dialog
        visible={dialogOpen}
        title="Cancel this trip?"
        message="3 passengers will be notified and offered alternatives. Frequent cancellations lower your reliability score."
        confirmLabel="Cancel trip"
        cancelLabel="Keep trip"
        destructive
        onConfirm={() => setDialogOpen(false)}
        onCancel={() => setDialogOpen(false)}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  topbar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    marginLeft: -10,
    paddingVertical: 8,
  },
  section: { gap: 12, marginTop: 28 },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, alignItems: 'center' },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  swatches: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
  swatch: { width: '22%', gap: 4 },
  swatchChip: { height: 44, borderWidth: 1 },
  driver: { flexDirection: 'row', alignItems: 'center', gap: 12 },
});
