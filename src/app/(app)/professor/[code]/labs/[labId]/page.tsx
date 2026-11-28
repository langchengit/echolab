import { LabSuite } from "@/components/labs/LabSuite";

export default async function ProfessorLabPage({ params }: { params: Promise<{ code: string; labId: string }> }) {
  const { code, labId } = await params;
  return <LabSuite mode="professor" courseCode={code} labId={labId} />;
}
