import type { Metadata, Viewport } from 'next';
import type { ReactNode } from 'react';
import { SITE } from '@/config/business';
import { siteUrl } from '@/lib/settings';
import './globals.css';

export const dynamic = 'force-dynamic';
export const viewport: Viewport = { themeColor: '#275e37' };
export const metadata: Metadata = {
  metadataBase: new URL(siteUrl()),
  title: { default: `${SITE.name} — ${SITE.descriptor}`, template: `%s | ${SITE.name}` },
  description: `${SITE.bigIdea}. ${SITE.promise}.`,
  icons: { icon: '/brand/symbol.svg' },
  openGraph: { siteName: SITE.name, locale: 'vi_VN', type: 'website' },
};
export default function RootLayout({ children }: { children: ReactNode }) {
  return (<html lang="vi"><body>{children}</body></html>);
}
