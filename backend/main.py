import os

import psycopg
from fastapi import FastAPI

app = FastAPI()


@app.get("/health")
def health():
    with psycopg.connect(os.environ["DATABASE_URL"], connect_timeout=3) as conn:
        row = conn.execute(
            "SELECT '[1, 0, 0]'::vector <=> '[1, 0, 0]'::vector"
        ).fetchone()

    return {"status": "ok", "cosine_distance": row[0]}