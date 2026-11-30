import { getEventBySlug } from '@/lib/queries';
import { icsText } from '@/lib/calendar';
import { siteUrl } from '@/lib/site';
import { isEnded } from '@/lib/dates';

export const dynamic = 'force-dynamic';

/** カレンダーに追加（.ics）。公開中・終わっていないイベントだけ */
export async function GET(_req: Request, { params }: { params: Promise<{ slug: string }> }) {
  const slug = (await params).slug.replace(/\.ics$/, '');
  const e = await getEventBySlug(slug);
  if (!e || !e.published || e.is_sample || isEnded(e.end_date)) return new Response('Not found', { status: 404 });
  return new Response(icsText(e, siteUrl()), {
    headers: {
      'Content-Type': 'text/calendar; charset=utf-8',
      'Content-Disposition': `attachment; filename="evenow-${encodeURIComponent(e.slug)}.ics"`,
      'Cache-Control': 'public, max-age=3600',
      'X-Robots-Tag': 'noindex',
    },
  });
}
