import type { StatusTone } from '@tripmate/ui';

const TONE: Record<StatusTone, string> = {
  neutral: 'bg-muted text-ink-2',
  brand: 'bg-accent-subtle text-accent-ink',
  success: 'bg-success-subtle text-success',
  warning: 'bg-warning-subtle text-warning-ink',
  danger: 'bg-danger-subtle text-danger-ink',
};

export function StatusBadge({ label, tone = 'neutral' }: { label: string; tone?: StatusTone }) {
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-semibold ${TONE[tone]}`}
    >
      <span className="size-1.5 rounded-full bg-current" aria-hidden="true" />
      {label}
    </span>
  );
}
