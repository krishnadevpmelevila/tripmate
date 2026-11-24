import { verificationStatusPresentation } from '@tripmate/ui';
import { useRouter } from 'expo-router';
import { Car, CheckCircle2, Plus } from 'lucide-react-native';
import { View } from 'react-native';
import { RequirementList } from '@/components/verification/RequirementList';
import { Banner, Button, Card, ErrorState, ListRow, Screen, ScreenHeader, Skeleton, StatusBadge, Text } from '@/components/ui';
import { useVerification } from '@/features/vehicles/api';
import { nextStepPresentation, vehicleBadge } from '@/features/vehicles/labels';
import { useTheme } from '@/theme';

/** M-P6 — Verification centre. */
export default function VerificationScreen() {
  const router = useRouter();
  const q = useVerification();
  const { colors } = useTheme();

  return (
    <Screen scroll>
      <ScreenHeader title="Verification" />
      {q.isPending ? (
        <View style={{ gap: 12 }}>
          <Skeleton height={72} />
          <Skeleton height={140} />
        </View>
      ) : q.isError ? (
        <ErrorState title="Couldn’t load verification" message={q.error.message} action={{ label: 'Try again', onPress: () => void q.refetch() }} />
      ) : (
        <View style={{ gap: 22 }}>
          {q.data.canOfferRides ? (
            <Banner tone="success" title="You’re verified to offer rides" />
          ) : (
            <View style={{ gap: 10 }}>
              <Banner
                tone={nextStepPresentation[q.data.nextStep].tone === 'danger' ? 'danger' : nextStepPresentation[q.data.nextStep].tone === 'success' ? 'success' : 'info'}
                title={nextStepPresentation[q.data.nextStep].label}
                message={nextStepPresentation[q.data.nextStep].detail}
              />
              <Text variant="callout" color="textSecondary">
                Our team reviews each document, usually within one working day. Files are stored privately and only seen by reviewers.
              </Text>
            </View>
          )}

          <View style={{ gap: 10 }}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
              <Text variant="overline" color="textSecondary">
                You
              </Text>
              {q.data.identity.status === 'MISSING' ? (
                <StatusBadge label="Not added" tone="neutral" />
              ) : (
                <StatusBadge {...verificationStatusPresentation[q.data.driverStatus]} />
              )}
            </View>
            <RequirementList
              requirements={[q.data.identity, ...(q.data.vehicles[0]?.requirements.filter((r) => r.documentType === 'DRIVING_LICENCE') ?? [])]}
              vehicleId={null}
            />
          </View>

          {q.data.vehicles.map(({ vehicle, status, requirements }) => (
            <View key={vehicle.id} style={{ gap: 10 }}>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                <Text variant="overline" color="textSecondary">
                  {vehicle.make} {vehicle.model} · {vehicle.registrationNumber}
                </Text>
                <StatusBadge {...vehicleBadge(status, requirements)} />
              </View>
              <RequirementList requirements={requirements.filter((r) => r.documentType !== 'DRIVING_LICENCE')} vehicleId={vehicle.id} />
            </View>
          ))}

          {q.data.vehicles.length === 0 ? (
            <Card padding={0}>
              <ListRow icon={Car} title="Add a vehicle" subtitle="Needed to offer rides" onPress={() => router.push('/vehicles/new')} />
            </Card>
          ) : (
            <Button label="Add another vehicle" icon={Plus} variant="secondary" onPress={() => router.push('/vehicles/new')} />
          )}
          {q.data.canOfferRides ? null : (
            <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center' }}>
              <CheckCircle2 size={16} color={colors.textSecondary} />
              <Text variant="footnote" color="textSecondary" style={{ flex: 1 }}>
                You can ride with others any time. Verification is needed only to offer rides.
              </Text>
            </View>
          )}
        </View>
      )}
    </Screen>
  );
}
