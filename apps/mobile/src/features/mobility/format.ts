export const fmtTime = (iso: string) => new Date(iso).toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' });
export const fmtDay = (iso: string) => {
  const d = new Date(iso);
  const today = new Date();
  const tomorrow = new Date(today.getTime() + 86_400_000);
  if (d.toDateString() === today.toDateString()) return 'Today';
  if (d.toDateString() === tomorrow.toDateString()) return 'Tomorrow';
  return d.toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short' });
};
export const fmtWalk = (m: number, end: 'start' | 'destination' = 'start') => (m < 50 ? `at your ${end}` : m < 1000 ? `${Math.round(m / 10) * 10} m walk` : `${(m / 1000).toFixed(1)} km walk`);
export const fmtMoney = (c: { amount: number; currency: string } | null) => (c ? (c.currency === 'INR' ? `₹${c.amount}` : `${c.amount} ${c.currency}`) : 'Free');
export const fmtKm = (m: number) => `${(m / 1000).toFixed(1)} km`;
export const fmtDuration = (s: number) => (s < 3600 ? `${Math.round(s / 60)} min` : `${Math.floor(s / 3600)} h ${Math.round((s % 3600) / 60)} min`);
export const memberName = (m: { firstName: string; lastInitial: string | null }) => `${m.firstName}${m.lastInitial ? ` ${m.lastInitial}.` : ''}`;
