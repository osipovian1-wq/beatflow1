import { NextResponse, after } from 'next/server';
import { maybeRunFreeTierCleanup } from '@/lib/free-tier';

export const dynamic = 'force-dynamic';

export async function GET() {
  after(() => maybeRunFreeTierCleanup('healthcheck'));
  return NextResponse.json({
    ok: true,
    service: 'beatflow',
    configured: Boolean(
      process.env.NEXT_PUBLIC_SUPABASE_URL &&
      process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY &&
      process.env.SUPABASE_SECRET_KEY
    ),
  });
}
