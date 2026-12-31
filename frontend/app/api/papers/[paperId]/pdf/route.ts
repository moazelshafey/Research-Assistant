export async function GET(
  _request: Request,
  { params }: { params: Promise<{ paperId: string }> },
) {
  const { paperId } = await params;
  const upstream = await fetch(
    `${process.env.FASTAPI_URL}/papers/${encodeURIComponent(paperId)}/pdf`,
  );

  const headers = new Headers();
  const contentType = upstream.headers.get("Content-Type");

  if (contentType) {
    headers.set("Content-Type", contentType);
  }

  return new Response(upstream.body, {
    status: upstream.status,
    headers,
  });
}