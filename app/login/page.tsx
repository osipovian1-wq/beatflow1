'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { motion } from 'framer-motion';
import { AudioWaveform, Loader2 } from 'lucide-react';
import { supabaseBrowser } from '@/lib/supabase/browser';
import { Alert } from '@/components/ui';

export default function LoginPage() {
  const router = useRouter();
  const [mode, setMode] = useState<'in' | 'up'>('in');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);
  const supabaseConfigured = Boolean(process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!supabaseConfigured) {
      setError('Сначала подключите Supabase: заполните NEXT_PUBLIC_SUPABASE_URL и NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY в .env.local.');
      return;
    }
    setBusy(true);
    setError(null);
    setInfo(null);
    try {
      const sb = supabaseBrowser();
      if (mode === 'in') {
        const { error } = await sb.auth.signInWithPassword({ email, password });
        if (error) setError(error.message === 'Invalid login credentials' ? 'Неверная почта или пароль' : error.message);
        else {
          router.replace('/');
          router.refresh();
        }
      } else {
        const { data, error } = await sb.auth.signUp({ email, password });
        if (error) setError(error.message);
        else if (!data.session) setInfo('Аккаунт создан. Подтвердите почту по ссылке из письма и войдите.');
        else {
          router.replace('/');
          router.refresh();
        }
      }
    } catch (e) {
      setError((e as Error).message || 'Не удалось подключиться к Supabase.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex min-h-dvh flex-col items-center justify-center px-4 py-10">
      <motion.div initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.4 }} className="card w-full max-w-sm p-6 sm:p-8">
        <div className="mb-6 flex items-center gap-3">
          <span className="grid h-11 w-11 place-items-center rounded-2xl bg-gradient-to-br from-accent to-indigo-500 shadow-glow">
            <AudioWaveform className="h-6 w-6 text-white" />
          </span>
          <div>
            <div className="text-xl font-semibold text-white">BeatFlow</div>
            <div className="text-xs text-zinc-400">Выпуск битов в один клик</div>
          </div>
        </div>

        <form onSubmit={submit} className="space-y-4">
          <div>
            <label className="label" htmlFor="email">Почта</label>
            <input id="email" className="input" type="email" required autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} />
          </div>
          <div>
            <label className="label" htmlFor="password">Пароль</label>
            <input id="password" className="input" type="password" required minLength={8}
              autoComplete={mode === 'in' ? 'current-password' : 'new-password'} value={password} onChange={(e) => setPassword(e.target.value)} />
            {mode === 'up' && <p className="mt-1 text-xs text-zinc-500">Не короче 8 символов</p>}
          </div>
          {!supabaseConfigured && <Alert tone="amber">Сайт собран, но для входа нужно подключить Supabase. Скопируйте .env.example в .env.local, заполните ключи Supabase и перезапустите сервер.</Alert>}
          {error && <Alert>{error}</Alert>}
          {info && <Alert tone="green">{info}</Alert>}
          <button className="btn-primary w-full" disabled={busy || !supabaseConfigured}>
            {busy && <Loader2 className="h-4 w-4 animate-spin" />}
            {mode === 'in' ? 'Войти' : 'Создать аккаунт'}
          </button>
        </form>

        <button className="mt-4 w-full text-center text-sm text-zinc-400 hover:text-white" disabled={!supabaseConfigured} onClick={() => { setMode(mode === 'in' ? 'up' : 'in'); setError(null); setInfo(null); }}>
          {mode === 'in' ? 'Нет аккаунта? Зарегистрироваться' : 'Уже есть аккаунт? Войти'}
        </button>
      </motion.div>
      <footer className="mt-6 flex flex-wrap justify-center gap-x-5 gap-y-2 text-xs text-zinc-500">
        <Link href="/about" className="hover:text-white">О BeatFlow</Link>
        <Link href="/terms" className="hover:text-white">Условия использования</Link>
        <Link href="/privacy" className="hover:text-white">Политика конфиденциальности</Link>
        <Link href="/data-deletion" className="hover:text-white">Удаление данных</Link>
      </footer>
    </div>
  );
}
