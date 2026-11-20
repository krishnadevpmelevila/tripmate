import { Suspense } from 'react';
import type { Metadata } from 'next';
import type { BookingMode } from '@tripmate/types';
import type { StatusTone } from '@tripmate/ui';
import { StatusBadge } from '@/components/StatusBadge';
import { getCities, getHealth } from '@/lib/api';

export const metadata: Metadata = { title: 'System status' };

const BOOKING_MODE: Record<BookingMode, { label: string; tone: StatusTone }> = {
  DISABLED: { label: 'Bookings disabled', tone: 'neutral' },
  PILOT: { label: 'Pilot', tone: 'brand' },
  PUBLIC: { label: 'Public', tone: 'success' },
};

function Panel({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="border-line bg-surface shadow-card rounded-card border">
      <h2 className="border-line border-b px-5 py-3.5 text-sm font-semibold">{title}</h2>
      {children}
    </section>
  );
}

function Skeleton() {
  return (
    <div className="space-y-3 p-5" aria-busy="true" aria-label="Loading">
      <div className="bg-muted h-4 w-2/3 animate-pulse rounded motion-reduce:animate-none" />
      <div className="bg-muted h-4 w-1/2 animate-pulse rounded motion-reduce:animate-none" />
    </div>
  );
}

function ErrorRow({ message }: { message: string }) {
  return (
    <p role="alert" className="text-danger-ink p-5 text-sm">
      {message}
    </p>
  );
}

async function Dependencies() {
  const result = await getHealth();
  if (!result.ok) return <ErrorRow message={result.error} />;
  const { status, version, uptimeSeconds, checks } = result.data;
  return (
    <div>
      <div className="flex flex-wrap items-center gap-x-6 gap-y-2 px-5 py-4 text-sm">
        <StatusBadge
          label={status === 'ok' ? 'Ready' : 'Not ready'}
          tone={status === 'ok' ? 'success' : 'danger'}
        />
        <span className="text-ink-2">API v{version}</span>
        <span className="text-ink-2">Up {Math.floor(uptimeSeconds / 60)} min</span>
      </div>
      <table className="w-full text-sm">
        <thead>
          <tr className="text-ink-2 border-line border-t text-left text-xs tracking-wide uppercase">
            <th className="px-5 py-2.5 font-semibold">Dependency</th>
            <th className="px-5 py-2.5 font-semibold">Status</th>
            <th className="px-5 py-2.5 font-semibold">Detail</th>
          </tr>
        </thead>
        <tbody>
          {Object.entries(checks).map(([name, c]) => (
            <tr key={name} className="border-line border-t">
              <td className="px-5 py-3 font-medium capitalize">{name}</td>
              <td className="px-5 py-3">
                <StatusBadge
                  label={c.status === 'ok' ? 'OK' : 'Down'}
                  tone={c.status === 'ok' ? 'success' : 'danger'}
                />
              </td>
              <td className="text-ink-2 px-5 py-3">
                {[c.message, c.latencyMs !== undefined ? `${c.latencyMs} ms` : null]
                  .filter(Boolean)
                  .join(' · ') || '—'}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

async function Cities() {
  const result = await getCities();
  if (!result.ok) return <ErrorRow message={result.error} />;
  if (result.data.length === 0) {
    return (
      <p className="text-ink-2 p-5 text-sm">No active cities. Run the reference seed on the API.</p>
    );
  }
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[520px] text-sm">
        <thead>
          <tr className="text-ink-2 text-left text-xs tracking-wide uppercase">
            <th className="px-5 py-2.5 font-semibold">City</th>
            <th className="px-5 py-2.5 font-semibold">Booking mode</th>
            <th className="px-5 py-2.5 font-semibold">Vehicles</th>
            <th className="px-5 py-2.5 font-semibold">Timezone</th>
          </tr>
        </thead>
        <tbody>
          {result.data.map((c) => (
            <tr key={c.id} className="border-line border-t">
              <td className="px-5 py-3">
                <div className="font-medium">{c.name}</div>
                <div className="text-ink-2 text-xs">
                  {c.state} · {c.slug}
                </div>
              </td>
              <td className="px-5 py-3">
                <StatusBadge {...BOOKING_MODE[c.bookingMode]} />
              </td>
              <td className="px-5 py-3">
                {c.supportedVehicleTypes.map((v) => (v === 'CAR' ? 'Car' : 'Bike')).join(', ')}
              </td>
              <td className="text-ink-2 px-5 py-3">{c.timezone}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export default function StatusPage() {
  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <header className="space-y-1">
        <h1 className="text-2xl font-bold tracking-tight">System status</h1>
        <p className="text-ink-2 text-sm">
          Live readiness of the TripMate API and the public configuration of each city. Admin
          sign-in and the operations modules arrive in Phase 5; this page reads only public
          endpoints.
        </p>
      </header>
      <Panel title="API & dependencies">
        <Suspense fallback={<Skeleton />}>
          <Dependencies />
        </Suspense>
      </Panel>
      <Panel title="Cities">
        <Suspense fallback={<Skeleton />}>
          <Cities />
        </Suspense>
      </Panel>
    </div>
  );
}
