export async function POST(
    request: Request
) {

    const upstream = await fetch(
        `${process.env.FASTAPI_URL}/chat`, 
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