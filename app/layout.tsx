import type { Metadata, Viewport } from 'next';
import './globals.css';
import { BackgroundFX } from '@/components/BackgroundFX';

export const metadata: Metadata = {
  title: 'BeatFlow — твоя музыкальная студия',
  description: 'Загружай биты, управляй релизами, сохраняй пресеты и публикуй музыку на YouTube и TikTok.',
};

export const viewport: Viewport = { themeColor: '#0a0a0f', width: 'device-width', initialScale: 1 };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="ru">
      <body className="font-sans antialiased">
        <BackgroundFX>{children}</BackgroundFX>
      </body>
    </html>
  );
}
