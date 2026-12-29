import { Suspense } from "react";

export default function Home() {
  return (
    <Suspense fallback={<p>Checking API status…</p>}>
      <ApiHealth />
    </Suspense>
  );
}



async function ApiHealth() {
const response = await fetch(`${process.env.FASTAPI_URL}/health`, {
    cache: "no-store",
  });

  if (!response.ok) {
    throw new Error(`FastAPI health check failed (${response.status})`);
  }

  const { status, cosine_distance } = await response.json();

  return (
    <main>
      <h1>PaperLens</h1>
      <p>API status: {status}</p>
      <p>pgvector cosine distance: {cosine_distance}</p>
    </main>
  );
}