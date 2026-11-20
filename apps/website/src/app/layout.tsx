import type { Metadata } from 'next';
import { Inter } from 'next/font/google';
import './globals.css';

const inter = Inter({ variable: '--font-inter', subsets: ['latin'] });

export const metadata: Metadata = {
  title: 'TripMate — Share the ride. Make the journey better.',
  description:
    'TripMate connects verified commuters in Kochi travelling the same way, so they can share cars and bikes and split running costs — every day, both ways.',
};

export default function RootLayout({ children }: LayoutProps<'/'>) {
  return (
    <html lang="en" className={`${inter.variable} h-full scroll-smooth antialiased`}>
      <body className="text-ink min-h-full font-sans">{children}</body>
    </html>
  );
}
