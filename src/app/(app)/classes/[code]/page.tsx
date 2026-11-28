import { LabSuite } from "@/components/labs/LabSuite";

export default async function StudentClassPage({ params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  return <LabSuite mode="student" courseCode={code} />;
}
