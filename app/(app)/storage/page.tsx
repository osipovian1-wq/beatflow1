import { Database } from 'lucide-react';
import { PageTitle } from '@/components/ui';
import { StorageManager } from '@/components/StorageManager';

export const dynamic = 'force-dynamic';

export default function StoragePage() {
  return (
    <>
      <PageTitle
        title="Хранилище и автоочистка"
        subtitle="Контроль свободного места и очистка устаревших файлов BeatFlow."
      />
      <StorageManager />
    </>
  );
}
