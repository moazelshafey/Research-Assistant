import os
import psycopg
from fastapi import FastAPI, HTTPException, UploadFile
from pypdf import PdfReader
from pypdf.errors import PdfReadError
from pgvector import Vector
from pgvector.psycopg import register_vector
from pydantic import BaseModel
from functools import lru_cache
from sentence_transformers import SentenceTransformer


MAX_PDF_BYTES = 100 * 1024 * 1024  # 100 MiB

app = FastAPI()


class PaperSearchRequest(BaseModel):
    query: str


@lru_cache(maxsize=1)
def get_embedding_model():
    return SentenceTransformer(
        "Qwen/Qwen3-Embedding-4B",
        truncate_dim=1536,
    )

@app.get("/health")
def health():
    with psycopg.connect(os.environ["DATABASE_URL"], connect_timeout=3) as conn:
        row = conn.execute(
            "SELECT '[1, 0, 0]'::vector <=> '[1, 0, 0]'::vector"
        ).fetchone()

    return {"status": "ok", "cosine_distance": row[0]}


@app.post("/papers", status_code=201)
def upload_paper(file: UploadFile):
    if file.size is not None and file.size > MAX_PDF_BYTES:
        raise HTTPException(status_code=400, detail="File size exceeds the limit of 100 MiB.")

    try: 
        reader = PdfReader(file.file)

        if reader.is_encrypted:
            raise HTTPException(status_code=400, detail="Encrypted PDFs are not supported.")

        pages = []
        for page_number, page in enumerate(reader.pages, start=1):
            text = page.extract_text()
            if text:
                pages.append({"page_number": page_number, "text": text})

    except PdfReadError as exc:
        raise HTTPException(status_code=400, detail=f"Failed to read PDF: {str(exc)}") from exc

    chunk_size = 200
    overlap = 30
    step = chunk_size - overlap
    passages = []

    for page in pages:
        words = page["text"].split()
        for chunk_index, start in enumerate(range(0, len(words), step)):
            end = start + chunk_size
            passages.append({
                "page_number": page["page_number"],
                "chunk_index": chunk_index,
                "content": " ".join(words[start:end])
            })

            if end >= len(words):
                break


    filename = file.filename
    if not filename:
        raise HTTPException(status_code=422, detail="The upload needs a filename.")



    vectors = get_embedding_model().encode(
        [passage["content"] for passage in passages],
        batch_size=4,
        normalize_embeddings=True,
    )


    for passage, vectors in zip(passages, vectors, strict=True):
        passage["embedding"] = vectors.tolist()


    with psycopg.connect(os.environ["DATABASE_URL"]) as conn:
        register_vector(conn)

        with conn.cursor() as cur:
            cur.execute(
                "INSERT INTO papers (filename) VALUES (%s) RETURNING id",
                (file.filename,)
            )

            paper_id = cur.fetchone()[0]

            passage_rows = [
                (
                    paper_id, 
                    passage["page_number"],
                    passage["chunk_index"],
                    passage["content"],
                    Vector(passage["embedding"])
                )
                for passage in passages
            ]

            cur.executemany(
                """
                INSERT INTO passages (paper_id, page_number, chunk_index, content, embedding)
                VALUES (%s, %s, %s, %s, %s)
                """,
                passage_rows
            )

    
    return {
        "paper_id": paper_id,
        "passages": passages,
        "passages_count": len(passages)
    } 


@app.post("/papers/{paper_id}/search")
def search_paper(paper_id: int, request: PaperSearchRequest):
    query = request.query.strip()
    if not query:
        raise HTTPException(status_code=400, detail="Query cannot be empty.")

    vector = get_embedding_model().encode(
            query,
            prompt_name="query",
            normalize_embeddings=True,
        )
    query_vector = Vector(vector.tolist())

    with psycopg.connect(os.environ["DATABASE_URL"]) as conn:
        register_vector(conn)

        with conn.cursor() as cur:
            cur.execute(
                """
                SELECT page_number, chunk_index, content, embedding <=> %s AS distance
                FROM passages
                WHERE paper_id = %s
                order BY distance, id
                LIMIT 5
                """,
                (query_vector, paper_id)
            )
            rows = cur.fetchall()


    return {
        "paper_id": paper_id,
        "query": query,
        "results": [
            {
                "page_number": row[0],
                "chunk_index": row[1],
                "content": row[2],
                "cosine_distance": row[3]
            }
            for row in rows
        ]
    }

