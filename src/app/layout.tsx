import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import localFont from 'next/font/local';
import './globals.css';
import { DirectionProvider, Toaster } from '@/components/UiComponents';
import { APP_DESCRIPTION, APP_NAME } from '@/lib/app-config';
import { locale } from '@/lib/locale';

const vazirmatn = localFont({
  src: './fonts/Vazirmatn.woff2',
  display: 'swap',
  weight: '100 900',
  variable: '--font-vazirmatn',
});

export const metadata: Metadata = {
  title: APP_NAME,
  description: APP_DESCRIPTION,
};

/** Applies the saved theme or system preference before first paint. */
const THEME_INIT_SCRIPT = `(() => {
  let dark = matchMedia('(prefers-color-scheme: dark)').matches;
  try {
    const saved = localStorage.getItem('theme');
    if (saved === 'dark' || saved === 'light') dark = saved === 'dark';
  } catch {}
  document.documentElement.classList.toggle('dark', dark);
  document.documentElement.dataset.theme = dark ? 'dark' : 'light';
})();`;

/**
 * Document shell only: html/body, font, theme, direction, toasts.
 * Auth and the app chrome live in the (app) route group; the (auth) group
 * renders bare pages such as /login.
 */
export default function RootLayout({ children }: Readonly<{ children: ReactNode }>) {
  return (
    <html
      lang={locale.lang}
      dir={locale.dir}
      className={`dark ${vazirmatn.variable}`}
      data-theme="dark"
      suppressHydrationWarning
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_INIT_SCRIPT }} />
      </head>
      <body className="bg-background font-sans text-foreground antialiased">
        <DirectionProvider>
          {children}
          <Toaster />
        </DirectionProvider>
      </body>
    </html>
  );
}
