import { EntryList } from '@/components/entry-admin';
import type { SearchParams } from '@/components/filters';

export default function Page({ searchParams }: { searchParams: SearchParams }) {
  return <EntryList area="content" searchParams={searchParams} />;
}
