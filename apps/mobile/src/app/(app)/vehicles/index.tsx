import { useRouter } from 'expo-router';
import { Bike, Car, Plus } from 'lucide-react-native';
import { View } from 'react-native';
import { Button, Card, Divider, EmptyState, ErrorState, ListRow, Screen, ScreenHeader, Skeleton, StatusBadge } from '@/components/ui';
import { useVehicles, useVerification } from '@/features/vehicles/api';
import { vehicleBadge } from '@/features/vehicles/labels';

/** M-P4 — My vehicles. */
export default function VehiclesScreen() {
  const router = useRouter();
  const vehicles = useVehicles();
  const verification = useVerification();
  const requirementsFor = (id: string) => verification.data?.vehicles.find((v) => v.vehicle.id === id)?.requirements;
  return (
    <Screen scroll>
      <ScreenHeader title="Vehicles" />
      {vehicles.isPending ? (
        <Card>
          <View style={{ gap: 10 }}>
            <Skeleton height={18} width="60%" />
            <Skeleton height={14} width="40%" />
          </View>
        </Card>
      ) : vehicles.isError ? (
        <ErrorState title="Couldn’t load vehicles" message={vehicles.error.message} action={{ label: 'Try again', onPress: () => void vehicles.refetch() }} />
      ) : vehicles.data.length === 0 ? (
        <Card padding={0}>
          <EmptyState icon={Car} title="No vehicles yet" message="Add the car or bike you’ll use to offer rides." action={{ label: 'Add a vehicle', onPress: () => router.push('/vehicles/new') }} />
        </Card>
      ) : (
        <View style={{ gap: 16 }}>
          <Card padding={0}>
            {vehicles.data.map((v, i) => (
              <View key={v.id}>
                {i > 0 ? <Divider inset={64} /> : null}
                <ListRow
                  icon={v.type === 'BIKE' ? Bike : Car}
                  title={`${v.make} ${v.model}`}
                  subtitle={`${v.colour} · ${v.registrationNumber}`}
                  trailing={<StatusBadge {...vehicleBadge(v.verificationStatus, requirementsFor(v.id))} />}
                  onPress={() => router.push(`/vehicles/${v.id}`)}
                />
              </View>
            ))}
          </Card>
          <Button label="Add a vehicle" icon={Plus} variant="secondary" fullWidth onPress={() => router.push('/vehicles/new')} />
        </View>
      )}
    </Screen>
  );
}
