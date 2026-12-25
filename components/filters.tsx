import Link from 'next/link';

export type Facet = { name: string; label: string; options: Record<string, string> };

/** Bộ lọc GET thuần: chạy được không cần JavaScript; di động gập trong <details>. */
export function Filters({ base, facets, values, query }: { base: string; facets: Facet[]; values: Record<string, string | undefined>; query?: string }) {
  const active = facets.filter((f) => values[f.name] && f.options[values[f.name]!]);
  const without = (name: string) => `${base}?${new URLSearchParams(Object.entries(values).filter(([k, v]) => k !== name && k !== 'page' && v) as [string, string][])}`;
  const form = (
    <form action={base} className="grid gap-4">
      <label><span className="label">Từ khóa</span><input name="q" className="input" defaultValue={query} /></label>
      {facets.map((f) => <label key={f.name}><span className="label">{f.label}</span><select name={f.name} className="input" defaultValue={values[f.name] ?? ''}><option value="">Tất cả</option>{Object.entries(f.options).map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></label>)}
      {values.sort && <input type="hidden" name="sort" value={values.sort} />}
      <button className="btn-primary" data-event="filter_apply">Lọc</button>
      <Link href={base} className="btn-outline">Xoá bộ lọc</Link>
    </form>
  );
  return (
    <aside aria-label="Bộ lọc">
      <details className="card lg:hidden"><summary className="min-h-11 cursor-pointer font-semibold">Bộ lọc{active.length ? ` (${active.length})` : ''}</summary><div className="mt-3">{form}</div></details>
      <div className="card hidden lg:block">{form}</div>
      {(active.length > 0 || values.q) && <p className="mt-3 flex flex-wrap gap-2">
        {values.q && <Link className="badge min-h-9 py-1.5" href={without('q')}>“{values.q}” ×</Link>}
        {active.map((f) => <Link key={f.name} className="badge min-h-9 py-1.5" href={without(f.name)}>{f.options[values[f.name]!]} ×</Link>)}
      </p>}
    </aside>
  );
}
export type SearchParams = Promise<Record<string, string | string[] | undefined>>;
export const flat = async (p: SearchParams) => Object.fromEntries(Object.entries(await p).map(([k, v]) => [k, Array.isArray(v) ? v[0] : v])) as Record<string, string | undefined>;
