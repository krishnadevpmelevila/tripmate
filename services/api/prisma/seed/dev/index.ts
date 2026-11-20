/**
 * DEVELOPMENT seed — fake users and vehicles for local work only.
 *
 * - Refuses to run when NODE_ENV=production or when DATABASE_URL looks remote.
 * - Every record is recognisable: names prefixed "DEV ", phones in +91 90000 0xxxx.
 * - Puts Kochi into PILOT booking mode and enrols the dev users in the pilot so the
 *   booking flow can be exercised locally. This never touches production policy.
 */
import { createSeedClient } from '../lib/client.js';

if (process.env['NODE_ENV'] === 'production') {
  console.error('Refusing to run the development seed with NODE_ENV=production.');
  process.exit(1);
}
const url = process.env['DATABASE_URL'] ?? '';
if (
  !/@(localhost|127\.0\.0\.1|postgres|db)(:\d+)?\//.test(url) &&
  process.env['ALLOW_DEV_SEED_REMOTE'] !== 'true'
) {
  console.error('Refusing to run the development seed against a non-local database.');
  process.exit(1);
}

const prisma = createSeedClient();

const DEV_USERS = [
  { phone: '+919000000001', firstName: 'DEV Anjali', role: 'PASSENGER', gender: 'FEMALE' },
  { phone: '+919000000002', firstName: 'DEV Rahul', role: 'DRIVER', gender: 'MALE' },
  { phone: '+919000000003', firstName: 'DEV Fathima', role: 'BOTH', gender: 'FEMALE' },
  { phone: '+919000000004', firstName: 'DEV Arjun', role: 'DRIVER', gender: 'MALE' },
] as const;

async function main() {
  const city = await prisma.city.findUnique({ where: { slug: 'kochi' } });
  if (!city) throw new Error('Run the reference seed first (npm run db:seed).');

  await prisma.cityPolicy.update({ where: { cityId: city.id }, data: { bookingMode: 'PILOT' } });

  for (const u of DEV_USERS) {
    const user = await prisma.user.upsert({
      where: { phone: u.phone },
      create: {
        phone: u.phone,
        phoneVerifiedAt: new Date(),
        rolePreference: u.role,
        homeCityId: city.id,
        isPilotParticipant: true,
        profile: { create: { firstName: u.firstName, gender: u.gender } },
      },
      update: { isPilotParticipant: true },
    });

    if (u.role !== 'PASSENGER') {
      await prisma.driverVerification.upsert({
        where: { userId: user.id },
        create: { userId: user.id, status: 'APPROVED', approvedAt: new Date(), notes: 'DEV seed' },
        update: {},
      });
      const reg = `KL07DEV${u.phone.slice(-2)}`;
      const existing = await prisma.vehicle.findFirst({
        where: { registrationNumber: reg, deletedAt: null },
      });
      if (!existing) {
        await prisma.vehicle.create({
          data: {
            ownerId: user.id,
            type: u.role === 'BOTH' ? 'BIKE' : 'CAR',
            make: u.role === 'BOTH' ? 'Honda' : 'Maruti Suzuki',
            model: u.role === 'BOTH' ? 'Activa 6G' : 'Swift',
            colour: 'White',
            registrationNumber: reg,
            seatCapacity: u.role === 'BOTH' ? 1 : 3,
            fuelType: 'PETROL',
            verificationStatus: 'APPROVED',
          },
        });
      }
    }
  }
  console.log(
    `Development seed complete: ${DEV_USERS.length} DEV users; Kochi booking mode = PILOT`,
  );
}

main()
  .catch((err) => {
    console.error(err);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
