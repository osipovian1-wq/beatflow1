import type { Metadata, Viewport } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'BeatFlow — выпуск битов в один клик',
  description: 'Загрузите бит, оформите его пресетом, опубликуйте на YouTube и получите TikTok-видео 9:16.',
};

export const viewport: Viewport = { themeColor: '#0a0a0f', width: 'device-width', initialScale: 1 };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="ru">
      <body className="font-sans antialiased">{children}</body>
    </html>
  );
}
