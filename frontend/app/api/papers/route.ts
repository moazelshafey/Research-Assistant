export async function POST(request: Request) {
    const formData = await request.formData();

    const upstream = await fetch(`${process.env.FASTAPI_URL}/papers`, {
        method: 'POST',
        body: formData,
    });

    return new Response(upstream.body, {
        status: upstream.status,
        headers: {
            "Content-Type": upstream.headers.get("Content-Type") ?? "application/json",
        }
    });
}