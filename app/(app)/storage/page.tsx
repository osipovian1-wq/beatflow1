import { PageTitle } from '@/components/ui';
import { StorageManager } from '@/components/StorageManager';
import { ServerMemoryManager } from '@/components/ServerMemoryManager';

export const dynamic = 'force-dynamic';

export default function StoragePage() {
  return (
    <>
      <PageTitle
        title="Ресурсы и автоочистка"
        subtitle="Оперативная память сервера, файловое хранилище и очистка устаревших файлов BeatFlow."
      />
      <ServerMemoryManager />
      <StorageManager />
    </>
  );
}
