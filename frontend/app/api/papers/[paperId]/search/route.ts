export async function POST(
    request: Request,
    { params }: { params: Promise<{ paperId: string }> }
) {
    const { paperId } = await params;

    const upstream = await fetch(
        `${process.env.FASTAPI_URL}/papers/${encodeURIComponent(paperId)}/search`, 
        {
            method: 'POST',
            headers: { "Content-Type": "application/json" },
            body: await request.text(),
        }
    );

    return new Response(upstream.body, {
        status: upstream.status,
        headers: {
            "Content-Type": upstream.headers.get("Content-Type") ?? "text/plain",
        }
    });
}