import type { Metadata } from 'next';
import QueryProvider from '@/shared/lib/QueryProvider';
import '@/theme/globals.css';

export const metadata: Metadata = {
  title: 'Relay · Product Analytics',
  description: 'Connect an app and inspect the events it sends.',
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="en"><body><QueryProvider>{children}</QueryProvider></body></html>;
}
