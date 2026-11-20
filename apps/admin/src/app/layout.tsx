import type { Metadata } from 'next';
import { Inter } from 'next/font/google';
import Link from 'next/link';
import { LogoMark } from '@/components/Logo';
import './globals.css';

const inter = Inter({ variable: '--font-inter', subsets: ['latin'] });

export const metadata: Metadata = {
  title: { default: 'TripMate Admin', template: '%s · TripMate Admin' },
  description: 'TripMate operations console',
  robots: { index: false, follow: false },
};

/** Only modules that exist are linked. New modules are added here as they ship (Phase 5). */
const NAV = [{ href: '/status', label: 'System status' }] as const;

export default function RootLayout({ children }: LayoutProps<'/'>) {
  return (
    <html lang="en" className={`${inter.variable} h-full antialiased`}>
      <body className="min-h-full font-sans">
        <div className="flex min-h-screen flex-col md:flex-row">
          <aside className="border-line bg-surface flex shrink-0 flex-col gap-6 border-b px-4 py-4 md:w-60 md:border-r md:border-b-0 md:py-6">
            <Link href="/status" className="flex items-center gap-2.5">
              <LogoMark />
              <span className="text-[17px] font-bold tracking-tight">
                TripMate <span className="text-ink-2 font-medium">Admin</span>
              </span>
            </Link>
            <nav aria-label="Main" className="flex gap-1 md:flex-col">
              {NAV.map((item) => (
                <Link
                  key={item.href}
                  href={item.href}
                  className="text-ink hover:bg-muted rounded-lg px-3 py-2 text-sm font-medium"
                >
                  {item.label}
                </Link>
              ))}
            </nav>
          </aside>
          <main className="flex-1 px-4 py-6 md:px-10 md:py-10">{children}</main>
        </div>
      </body>
    </html>
  );
}
