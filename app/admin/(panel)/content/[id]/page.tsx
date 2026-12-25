import { EditEntry } from '@/components/entry-admin';

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  return <EditEntry area="content" id={(await params).id} />;
}
