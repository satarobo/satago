import { NewEntry } from '@/components/entry-admin';
import type { SearchParams } from '@/components/filters';

export default function Page({ searchParams }: { searchParams: SearchParams }) {
  return <NewEntry area="content" searchParams={searchParams} />;
}
