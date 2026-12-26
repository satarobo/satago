import { PAGE_IMAGES, staticImage } from '@/config/images';
import type { ReactNode } from 'react';
import type { SearchParams } from './filters';
import { flat } from './filters';
import { LeadForm } from './lead-form';
import { Breadcrumb, Hero } from './ui';

export async function Contact({ page, title, lead, crumb, searchParams, role, children }: { page: string; title: string; lead: string; crumb: string; searchParams: SearchParams; role?: string; children?: ReactNode }) {
  const p = await flat(searchParams);
  return (
    <>
      <Hero title={title} lead={lead} image={staticImage(PAGE_IMAGES[page])} />
      <div className="wrap max-w-3xl pb-12">
        <Breadcrumb items={[[crumb]]} />
        {children}
        {(p.program || p.destination) && <p className="mb-3">Bạn đang hỏi về: <strong>{p.program ?? p.destination}</strong></p>}
        <LeadForm role={p.role ?? role} program={p.program} destination={p.destination} grade={p.grade} />
      </div>
    </>
  );
}
