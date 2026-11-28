import { LabSuite } from "@/components/labs/LabSuite";

export default async function ProfessorClassPage({ params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  return <LabSuite mode="professor" courseCode={code} />;
}
