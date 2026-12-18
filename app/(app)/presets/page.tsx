import { currentUser, supabaseServer } from '@/lib/supabase/server';
import { signMany } from '@/lib/signed';
import { PresetManager } from '@/components/PresetManager';
import { PageTitle } from '@/components/ui';
import type { Preset } from '@/lib/types';

export default async function PresetsPage() {
  const user = (await currentUser())!;
  const sb = await supabaseServer();
  const { data } = await sb.from('presets').select('*').order('updated_at', { ascending: false });
  const presets = (data ?? []) as unknown as Preset[];
  const covers = await signMany('covers', presets.map((p) => p.cover_path), 7200);

  return (
    <>
      <PageTitle title="Пресеты" subtitle="Шаблоны оформления: выберите один при загрузке бита — поля заполнятся сами" />
      <PresetManager userId={user.id} presets={presets} covers={covers} />
    </>
  );
}
