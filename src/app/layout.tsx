import type { Metadata } from 'next';
import { Inter, JetBrains_Mono } from 'next/font/google';
import './globals.css';

const inter = Inter({ subsets: ['latin'], variable: '--font-inter' });
const mono = JetBrains_Mono({ subsets: ['latin'], variable: '--font-mono' });

export const metadata: Metadata = {
  title: 'EmberGrid — Winter Emergency Intelligence',
  description: 'Simulate winter power outages in Syracuse, NY. Explore shelter demand, road access and backup generator placement over 24 hours.',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className="dark">
      <body className={`${inter.variable} ${mono.variable} min-h-dvh bg-midnight font-sans text-snow tabular-nums antialiased`}>
        {children}
      </body>
    </html>
  );
}
