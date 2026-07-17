import { Suspense } from "react";
import { PactView } from "@/components/pact-view";

export default async function PactPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const validShape = /^\d{1,78}$/.test(id);
  const pactId = validShape ? BigInt(id) : undefined;
  const maxUint256 = (1n << 256n) - 1n;

  if (pactId === undefined || pactId > maxUint256) {
    return (
      <main className="shell page-shell">
        <div className="empty-state">
          <h1>That Vouch ID is not valid.</h1>
        </div>
      </main>
    );
  }

  return (
    <Suspense
      fallback={
        <main className="shell page-shell">
          <div className="loading-card">Loading Vouch…</div>
        </main>
      }
    >
      <PactView pactId={pactId} />
    </Suspense>
  );
}
