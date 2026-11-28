import { LabSuite } from "@/components/labs/LabSuite";

export default async function StudentLabPage({ params }: { params: Promise<{ code: string; labId: string }> }) {
  const { code, labId } = await params;
  return <LabSuite mode="student" courseCode={code} labId={labId} />;
}
