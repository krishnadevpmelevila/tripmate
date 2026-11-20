/**
 * Reference seed — configuration every environment needs (including production):
 * cities, regulatory policy, service areas and document requirements.
 * Contains no users or personal data. Safe to re-run.
 */
import type { DocumentType, VehicleType } from '../../../src/generated/prisma/enums.js';
import { createSeedClient } from '../lib/client.js';
import { DEFAULT_MATCHING_WEIGHTS, KOCHI_BOUNDARY, KOCHI_SERVICE_AREAS } from './kochi.js';

const prisma = createSeedClient();

const documentRequirements: {
  vehicleType: VehicleType | null;
  documentType: DocumentType;
  requiresExpiry: boolean;
  description: string;
}[] = [
  {
    vehicleType: null,
    documentType: 'IDENTITY_AADHAAR',
    requiresExpiry: false,
    description: 'Government photo ID (Aadhaar, passport, PAN or voter ID)',
  },
  {
    vehicleType: 'CAR',
    documentType: 'DRIVING_LICENCE',
    requiresExpiry: true,
    description: 'Valid driving licence covering LMV',
  },
  {
    vehicleType: 'CAR',
    documentType: 'REGISTRATION_CERTIFICATE',
    requiresExpiry: false,
    description: 'Vehicle registration certificate (RC)',
  },
  {
    vehicleType: 'CAR',
    documentType: 'INSURANCE',
    requiresExpiry: true,
    description: 'Valid motor insurance policy',
  },
  {
    vehicleType: 'CAR',
    documentType: 'PUC',
    requiresExpiry: true,
    description: 'Pollution Under Control certificate',
  },
  {
    vehicleType: 'BIKE',
    documentType: 'DRIVING_LICENCE',
    requiresExpiry: true,
    description: 'Valid driving licence covering MCWG',
  },
  {
    vehicleType: 'BIKE',
    documentType: 'REGISTRATION_CERTIFICATE',
    requiresExpiry: false,
    description: 'Vehicle registration certificate (RC)',
  },
  {
    vehicleType: 'BIKE',
    documentType: 'INSURANCE',
    requiresExpiry: true,
    description: 'Valid motor insurance policy',
  },
  {
    vehicleType: 'BIKE',
    documentType: 'PUC',
    requiresExpiry: true,
    description: 'Pollution Under Control certificate',
  },
];

async function main() {
  const city = await prisma.city.upsert({
    where: { slug: 'kochi' },
    create: {
      slug: 'kochi',
      name: 'Kochi',
      state: 'Kerala',
      countryCode: 'IN',
      timezone: 'Asia/Kolkata',
      currency: 'INR',
      locales: ['en-IN', 'ml-IN'],
      supportedVehicleTypes: ['CAR', 'BIKE'],
      centerLat: 10.0159,
      centerLng: 76.3419,
      boundaryGeoJson: KOCHI_BOUNDARY,
      isActive: true,
    },
    update: { boundaryGeoJson: KOCHI_BOUNDARY },
  });

  // Regulated capabilities start OFF. Enable per city only after legal review.
  await prisma.cityPolicy.upsert({
    where: { cityId: city.id },
    create: {
      cityId: city.id,
      bookingMode: 'DISABLED',
      bikePoolingEnabled: false,
      costSharingEnabled: false,
      paymentsEnabled: false,
      commissionEnabled: false,
      matchingWeights: DEFAULT_MATCHING_WEIGHTS,
      legalReviewNote:
        'Pending review: aggregator guidelines, private-vehicle cost-sharing, two-wheeler pillion pooling, insurance.',
    },
    update: {},
  });

  for (const area of KOCHI_SERVICE_AREAS) {
    await prisma.serviceArea.upsert({
      where: { cityId_name: { cityId: city.id, name: area.name } },
      create: { cityId: city.id, name: area.name, geoJson: area.geoJson, kind: 'CORE' },
      update: { geoJson: area.geoJson },
    });
  }

  for (const req of documentRequirements) {
    const existing = await prisma.documentRequirement.findFirst({
      where: { cityId: city.id, vehicleType: req.vehicleType, documentType: req.documentType },
    });
    if (existing) {
      await prisma.documentRequirement.update({ where: { id: existing.id }, data: req });
    } else {
      await prisma.documentRequirement.create({ data: { cityId: city.id, ...req } });
    }
  }

  console.log(`Reference seed complete: city=${city.slug}`);
}

main()
  .catch((err) => {
    console.error(err);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
