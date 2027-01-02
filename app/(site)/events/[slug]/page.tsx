import type { Metadata } from 'next';
import { EventView, eventMetadata } from './view';

export const dynamic = 'force-dynamic';

export async function generateMetadata({ params, searchParams }: { params: Promise<{ slug: string }>; searchParams: Promise<{ d?: string; n?: string }> }): Promise<Metadata> {
  const { d, n } = await searchParams;
  return eventMetadata((await params).slug, 'ja', d, n);
}

export default async function EventPage({ params, searchParams }: { params: Promise<{ slug: string }>; searchParams: Promise<{ ref?: string }> }) {
  return EventView({ slug: (await params).slug, searchParams, lang: 'ja' });
}
