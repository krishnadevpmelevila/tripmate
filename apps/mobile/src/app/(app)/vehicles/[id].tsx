import { useLocalSearchParams, useRouter } from 'expo-router';
import { Trash2 } from 'lucide-react-native';
import { useState } from 'react';
import { View } from 'react-native';
import { RequirementList } from '@/components/verification/RequirementList';
import { Banner, Button, Card, Dialog, ErrorState, Screen, ScreenHeader, Skeleton, StatusBadge, Text } from '@/components/ui';
import { useRemoveVehicle, useVerification } from '@/features/vehicles/api';
import { vehicleBadge } from '@/features/vehicles/labels';
import { ApiError } from '@/lib/api/client';

/** Vehicle detail: documents needed for this vehicle and removal. */
export default function VehicleDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const verification = useVerification();
  const remove = useRemoveVehicle();
  const [confirming, setConfirming] = useState(false);
  const entry = verification.data?.vehicles.find((v) => v.vehicle.id === id);

  return (
    <Screen scroll>
      <ScreenHeader title="Vehicle" />
      {verification.isPending ? (
        <Skeleton height={80} />
      ) : verification.isError ? (
        <ErrorState title="Couldn’t load this vehicle" message={verification.error.message} action={{ label: 'Try again', onPress: () => void verification.refetch() }} />
      ) : !entry ? (
        <ErrorState title="Vehicle not found" message="It may have been removed." action={{ label: 'Back to vehicles', onPress: () => router.replace('/vehicles') }} />
      ) : (
        <View style={{ gap: 20 }}>
          <Card variant="muted">
            <View style={{ gap: 6 }}>
              <Text variant="title2">
                {entry.vehicle.make} {entry.vehicle.model}
              </Text>
              <Text variant="callout" color="textSecondary">
                {entry.vehicle.colour} · {entry.vehicle.registrationNumber} · {entry.vehicle.seatCapacity} passenger seat{entry.vehicle.seatCapacity === 1 ? '' : 's'}
              </Text>
              <StatusBadge {...vehicleBadge(entry.status, entry.requirements)} />
            </View>
          </Card>
          <View style={{ gap: 10 }}>
            <Text variant="overline" color="textSecondary">
              Documents
            </Text>
            <RequirementList requirements={entry.requirements} vehicleId={entry.vehicle.id} />
          </View>
          {remove.error ? <Banner tone="danger" title={remove.error instanceof ApiError ? remove.error.message : 'Couldn’t remove the vehicle'} /> : null}
          <Button label="Remove vehicle" icon={Trash2} variant="ghost" onPress={() => setConfirming(true)} />
          <Dialog
            visible={confirming}
            title="Remove this vehicle?"
            message="You’ll need to add it and its documents again to use it for rides."
            confirmLabel="Remove"
            destructive
            loading={remove.isPending}
            onCancel={() => setConfirming(false)}
            onConfirm={() =>
              remove.mutate(entry.vehicle.id, {
                onSuccess: () => router.replace('/vehicles'),
                onSettled: () => setConfirming(false),
              })
            }
          />
        </View>
      )}
    </Screen>
  );
}
