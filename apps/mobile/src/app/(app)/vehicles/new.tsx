import type { FuelType, VehicleType } from '@tripmate/types';
import { createVehicleBody } from '@tripmate/validation';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { Banner, Button, Chip, Screen, ScreenHeader, SegmentedControl, Text, TextField } from '@/components/ui';
import { useCreateVehicle } from '@/features/vehicles/api';
import { ApiError } from '@/lib/api/client';

const FUELS: { value: FuelType; label: string }[] = [
  { value: 'PETROL', label: 'Petrol' },
  { value: 'DIESEL', label: 'Diesel' },
  { value: 'CNG', label: 'CNG' },
  { value: 'ELECTRIC', label: 'Electric' },
  { value: 'HYBRID', label: 'Hybrid' },
];

/** M-P5 — Add a vehicle. */
export default function NewVehicleScreen() {
  const router = useRouter();
  const create = useCreateVehicle();
  const [type, setType] = useState<VehicleType>('CAR');
  const [form, setForm] = useState({ make: '', model: '', colour: '', registrationNumber: '', year: '', seats: 3 });
  const [fuel, setFuel] = useState<FuelType | null>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});

  const submit = () => {
    const parsed = createVehicleBody.safeParse({
      type,
      make: form.make,
      model: form.model,
      colour: form.colour,
      registrationNumber: form.registrationNumber,
      year: form.year ? Number(form.year) : null,
      fuelType: fuel,
      seatCapacity: type === 'BIKE' ? 1 : form.seats,
    });
    if (!parsed.success) {
      setErrors(Object.fromEntries(parsed.error.issues.map((i) => [String(i.path[0]), i.message])));
      return;
    }
    create.mutate(parsed.data, { onSuccess: (v) => router.replace(`/vehicles/${v.id}`) });
  };

  const field = (key: keyof typeof form, label: string, extra: object = {}) => (
    <TextField
      label={label}
      value={String(form[key])}
      onChangeText={(t) => {
        setForm({ ...form, [key]: t });
        setErrors({ ...errors, [key]: '' });
      }}
      error={errors[key] || undefined}
      {...extra}
    />
  );

  return (
    <Screen scroll>
      <ScreenHeader title="Add a vehicle" />
      <View style={styles.body}>
        <SegmentedControl<VehicleType>
          accessibilityLabel="Vehicle type"
          value={type}
          onChange={setType}
          options={[
            { value: 'CAR', label: 'Car' },
            { value: 'BIKE', label: 'Bike / scooter' },
          ]}
        />
        {field('registrationNumber', 'Registration number', { autoCapitalize: 'characters', placeholder: 'KL 07 AB 4821', helper: 'As printed on your RC. It can’t be changed later.' })}
        {field('make', 'Make', { placeholder: type === 'CAR' ? 'Maruti Suzuki' : 'Honda' })}
        {field('model', 'Model', { placeholder: type === 'CAR' ? 'Swift' : 'Activa 6G' })}
        {field('colour', 'Colour', { placeholder: 'White' })}
        {field('year', 'Year (optional)', { keyboardType: 'number-pad', maxLength: 4 })}
        <View style={{ gap: 8 }}>
          <Text variant="subhead">Fuel (optional)</Text>
          <View style={styles.chips}>
            {FUELS.map((f) => (
              <Chip key={f.value} label={f.label} selected={fuel === f.value} onPress={() => setFuel(fuel === f.value ? null : f.value)} />
            ))}
          </View>
        </View>
        {type === 'CAR' ? (
          <View style={{ gap: 8 }}>
            <Text variant="subhead">Seats for passengers</Text>
            <View style={styles.chips}>
              {[1, 2, 3, 4].map((n) => (
                <Chip key={n} label={String(n)} selected={form.seats === n} onPress={() => setForm({ ...form, seats: n })} />
              ))}
            </View>
          </View>
        ) : (
          <Banner tone="info" title="One pillion passenger" message="Both riders must wear helmets." />
        )}
        {create.error ? <Banner tone="danger" title={create.error instanceof ApiError ? create.error.message : 'Couldn’t add the vehicle'} /> : null}
        <Button label="Add vehicle" fullWidth loading={create.isPending} onPress={submit} />
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  body: { gap: 16, paddingTop: 8 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
});
