import { ChangesView } from "../../../../components/ChangesView";

export default async function DocumentChangesPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  return <ChangesView docId={id} />;
}
