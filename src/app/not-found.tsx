import Link from "next/link";

export default function NotFound() {
  return (
    <main>
      <h1>Page not found</h1>
      <Link href="/login" className="btn" style={{ alignSelf: "flex-start" }}>
        Back to Benchlog
      </Link>
    </main>
  );
}
