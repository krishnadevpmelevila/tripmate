import { describe, expect, it } from 'vitest';
import { createVehicleBody, normaliseRegistration, registrationNumber, updateMeBody } from './index.js';

describe('registration numbers', () => {
  it.each([
    ['kl-07 ab 4821', 'KL07AB4821'],
    ['KL 7 A 123', 'KL7A123'],
    ['22 BH 1234 AA', '22BH1234AA'],
  ])('normalises %s', (input, out) => expect(normaliseRegistration(input)).toBe(out));

  it.each(['KL07AB4821', 'DL1CAB1234', 'KL7C1234', '22BH1234AA'])('accepts %s', (v) => {
    expect(registrationNumber.safeParse(v).success).toBe(true);
  });

  it.each(['1234', 'KL07AB48', 'KLAB4821', '<script>', 'KL07AB48210'])('rejects %s', (v) => {
    expect(registrationNumber.safeParse(v).success).toBe(false);
  });
});

describe('createVehicleBody', () => {
  const base = { make: 'Honda', model: 'Activa', colour: 'Grey', registrationNumber: 'KL 07 AB 4821' };
  it('limits bikes to one passenger', () => {
    expect(createVehicleBody.safeParse({ ...base, type: 'BIKE', seatCapacity: 2 }).success).toBe(false);
    expect(createVehicleBody.safeParse({ ...base, type: 'BIKE', seatCapacity: 1 }).success).toBe(true);
  });
  it('normalises the registration in the parsed output', () => {
    const r = createVehicleBody.parse({ ...base, type: 'CAR', seatCapacity: 3 });
    expect(r.registrationNumber).toBe('KL07AB4821');
  });
});

describe('updateMeBody', () => {
  it('accepts Malayalam names and rejects symbols', () => {
    expect(updateMeBody.safeParse({ firstName: 'അഞ്ജലി' }).success).toBe(true);
    expect(updateMeBody.safeParse({ firstName: 'Anjali<b>' }).success).toBe(false);
  });
  it('rejects empty updates', () => {
    expect(updateMeBody.safeParse({}).success).toBe(false);
  });
});
