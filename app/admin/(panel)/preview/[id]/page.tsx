import { eq } from 'drizzle-orm';
import { notFound } from 'next/navigation';
import { Denied, Title } from '@/components/admin';
import { Markdown } from '@/components/markdown';
import { kindSpec, STATUS_LABELS } from '@/config/fields';
import { db } from '@/db/client';
import { entries, revisions } from '@/db/schema';
import { can } from '@/lib/rbac';
import { requireActor } from '@/lib/session';

export default async function Preview({ params }: { params: Promise<{ id: string }> }) {
  const actor = await requireActor();
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound();
  const [rev] = await db.select().from(revisions).where(eq(revisions.id, id));
  if (!rev) notFound();
  const [entry] = await db.select().from(entries).where(eq(entries.id, rev.entryId));
  const spec = kindSpec(entry.kind);
  if (!can(actor, `${spec.area}.read`)) return <Denied />;
  const d = rev.data;
  return (
    <>
      <p className="mb-4 rounded-lg bg-accent p-3 font-semibold">Xem trước phiên bản {rev.version} ({STATUS_LABELS[rev.status]}) — không công khai.</p>
      <Title>{d.title}</Title>
      <article className="card">
        {d.summary && <p className="text-lg text-muted">{d.summary}</p>}
        <Markdown source={d.body ?? ''} />
        <dl className="mt-6 border-t border-line pt-4 text-sm">{spec.fields.filter((f) => !['title', 'summary', 'body'].includes(f.name) && d[f.name] !== undefined && d[f.name] !== '').map((f) => <div key={f.name} className="py-1"><dt className="font-semibold">{f.label}</dt><dd>{Array.isArray(d[f.name]) ? d[f.name].map((x: any) => (Array.isArray(x) ? x.join(' — ') : x)).join('; ') : String(d[f.name])}</dd></div>)}</dl>
      </article>
    </>
  );
}
