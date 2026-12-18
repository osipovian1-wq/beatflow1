import { currentUser, supabaseServer } from '@/lib/supabase/server';
import { signMany } from '@/lib/signed';
import { UploadWizard } from '@/components/UploadWizard';
import { PageTitle } from '@/components/ui';
import type { Preset } from '@/lib/types';

export default async function UploadPage() {
  const user = (await currentUser())!;
  const sb = await supabaseServer();
  const { data } = await sb.from('presets').select('*').order('name');
  const presets = (data ?? []) as unknown as Preset[];
  const presetCovers = await signMany('covers', presets.map((p) => p.cover_path), 7200);

  return (
    <>
      <PageTitle title="Загрузить новый бит" subtitle="Файл → оформление → готово. Всё остальное сделает BeatFlow." />
      <UploadWizard userId={user.id} presets={presets} presetCovers={presetCovers} />
    </>
  );
}
