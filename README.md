
**Ask questions about research papers and follow answers back to the source.**

PaperLens is a self-hosted, AI-powered research assistant that lets you upload scientific papers, search their contents using semantic similarity, and generate answers backed by page-level citations.

Built with Retrieval-Augmented Generation (RAG), PaperLens combines local language models with vector search to help you explore research papers and verify answers against their original sources.

## Features

- **PDF Library** — Upload, store, and manage research papers.
- **Semantic Search** — Discover relevant passages based on meaning, even when the wording differs.
- **AI-Powered Q&A** — Ask natural-language questions about your papers.
- **Source Citations** — Trace individual claims back to specific pages in the original PDF.
- **Evidence-Aware Responses** — Report insufficient evidence when retrieved passages cannot support an answer.
- **Mathematical Rendering** — Display mathematical expressions and equations using KaTeX.
- **Local AI Inference** — Run embedding and language models locally without requiring a hosted LLM API.
- **Persistent Storage** — Preserve documents, embeddings, and downloaded models across container restarts.

## Tech Stack

| Component | Technology |
|---|---|
| Frontend | Next.js 16, React 19, TypeScript |
| Styling | Tailwind CSS |
| Backend | FastAPI, Python 3.12 |
| Database | PostgreSQL 17 |
| Vector Search | pgvector |
| Embedding Model | Qwen3-Embedding-0.6B |
| Language Model | Qwen3-1.7B |
| Machine Learning | PyTorch, Hugging Face Transformers, Sentence Transformers |
| PDF Processing | pypdf |
| Mathematical Rendering | KaTeX |
| Database Administration | pgAdmin 4 |
| Infrastructure | Docker Compose |

## Architecture

```mermaid
flowchart TD
    A[User] --> B[Next.js Frontend]
    B --> C[FastAPI Backend]

    C --> D[PDF Processing]
    D --> E[Text Chunking]
    E --> F[Embedding Model]
    F --> G[(PostgreSQL + pgvector)]

    C --> H[Semantic Search]
    H --> F
    H --> G

    G --> I[Relevant Passages]
    I --> J[Qwen3 Language Model]
    J --> K[Answer with Citations]
    K --> B

    D --> L[(PDF Storage)]
    B -->|Open cited page| C
    C --> L
```

## How It Works

PaperLens uses a Retrieval-Augmented Generation pipeline consisting of three main stages.

### 1. Document Ingestion

When a PDF is uploaded, PaperLens:

1. Extracts text from each page using `pypdf`.
2. Splits the text into overlapping passages.
3. Generates a vector embedding for each passage.
4. Stores the passages, embeddings, and page metadata in PostgreSQL.
5. Saves the original PDF for future citation access.

| Parameter | Value |
|---|---|
| Maximum PDF size | 50 MiB |
| Chunk size | 200 words |
| Chunk overlap | 30 words |
| Embedding dimensions | 1024 |
| Embedding batch size | 4 |

Each passage retains its original page number, allowing generated answers to reference the source document directly.

### 2. Semantic Retrieval

When a user submits a query, PaperLens converts it into a vector embedding and compares it against the stored passage embeddings using cosine distance.

The five closest passages are retrieved from the selected papers.

```sql
ORDER BY passages.embedding <=> query_vector
LIMIT 5
```

A lower cosine distance indicates a closer semantic match.

### 3. Answer Generation

The retrieved passages are provided to the language model alongside the user's question.

The model is instructed to:

- Answer using the supplied evidence.
- Break factual statements into individual claims.
- Associate each claim with supporting sources.
- Format mathematical expressions using LaTeX.
- Report insufficient evidence when appropriate.

The backend validates the response structure and citation references before returning the answer to the frontend.

## Getting Started

### Prerequisites

- [Docker](https://www.docker.com/)
- Docker Compose
- An NVIDIA GPU with GPU access configured for Docker
- Internet access for the initial container builds and model downloads

The current Docker Compose configuration reserves one NVIDIA GPU for the backend.

### Installation

Clone the repository and navigate to its root directory.

Optionally, create a `.env` file in the project root to provide a Hugging Face access token.

```env
HF_TOKEN=your_huggingface_token
```

Build and start the application.

```bash
docker compose up --build
```

To run the application in the background:

```bash
docker compose up --build -d
```

Docker Compose automatically initializes PostgreSQL, enables the `pgvector` extension, applies the database schema, and starts the application services.

### Access the Application

| Service | URL |
|---|---|
| PaperLens | http://localhost:3000 |
| Backend API | http://localhost:8000 |
| Swagger UI | http://localhost:8000/docs |
| ReDoc | http://localhost:8000/redoc |
| Health Check | http://localhost:8000/health |
| pgAdmin | http://localhost:5050 |

> [!NOTE]
> The first PDF upload and the first question may take longer while the embedding and language models are downloaded and loaded into memory. Downloaded models are cached in a persistent Docker volume.

## Usage

### Upload a Paper

1. Open PaperLens in your browser.
2. Select a PDF from the **Paper library** panel.
3. Click **Upload PDF**.
4. Wait for text extraction and embedding generation to complete.

### Ask Questions

Select an active paper and enter a question.

Example questions:

- What is the main contribution of this paper?
- What methodology did the authors use?
- What datasets were used during evaluation?
- How does the proposed approach compare with previous methods?
- What limitations do the authors acknowledge?

Generated answers include numbered citations and links to the corresponding PDF pages.

### Search for Passages

Use **Find passages** to explore specific topics within a paper.

Example queries:

- Training methodology
- Experimental results
- Model architecture
- Sample selection criteria
- Computational complexity

Search results include the passage text, page number, and cosine distance.

## API Reference

The FastAPI backend provides endpoints for document ingestion, retrieval, and question answering.

Interactive API documentation is available at [Swagger UI](http://localhost:8000/docs).

| Method | Endpoint | Description |
|---|---|---|
| `GET` | `/health` | Check database connectivity and vector operations |
| `POST` | `/papers` | Upload and process a PDF |
| `GET` | `/papers` | Retrieve all uploaded papers |
| `GET` | `/papers/{paper_id}/pdf` | Retrieve the original PDF |
| `POST` | `/papers/{paper_id}/search` | Search within a single paper |
| `POST` | `/search` | Search across multiple papers |
| `POST` | `/chat` | Generate an answer with supporting citations |

### Upload a PDF

```bash
curl -X POST http://localhost:8000/papers \
  -F "file=@paper.pdf"
```

Example response:

```json
{
  "paper_id": 1,
  "filename": "paper.pdf",
  "passages_count": 84
}
```

### Search a Paper

`POST /papers/1/search`

```json
{
  "query": "How was the model trained?"
}
```

### Ask a Question

`POST /chat`

```json
{
  "query": "What is the main contribution of this paper?",
  "paper_ids": [1]
}
```

Example response:

```json
{
  "status": "answered",
  "answer": "- The authors introduce a new method for reducing computational complexity. [1]",
  "citations": [
    {
      "number": 1,
      "paper_id": 1,
      "passage_id": 12,
      "filename": "paper.pdf",
      "page_number": 3
    }
  ]
}
```

When the retrieved passages provide insufficient evidence, the API can return:

```json
{
  "status": "insufficient_evidence",
  "answer": "The selected paper did not provide enough evidence.",
  "citations": []
}
```

### Search Across Multiple Papers

`POST /search`

```json
{
  "query": "What evaluation metrics were used?",
  "paper_ids": [1, 2, 3]
}
```

The backend supports multi-paper retrieval and question answering. The current web interface supports one active paper at a time.

## Database Design

PaperLens uses PostgreSQL with the `pgvector` extension to store document metadata, extracted passages, and vector embeddings.

```mermaid
erDiagram
    PAPERS ||--o{ PASSAGES : contains

    PAPERS {
        bigint id PK
        text filename
        timestamptz created_at
    }

    PASSAGES {
        bigint id PK
        bigint paper_id FK
        integer page_number
        integer chunk_index
        text content
        vector embedding
    }
```

Each passage belongs to a paper and contains a 1024-dimensional embedding used for semantic retrieval.

## Persistent Storage

PaperLens uses named Docker volumes to preserve application data.

| Volume | Purpose | Container Path |
|---|---|---|
| `pgdata` | PostgreSQL data and embeddings | `/var/lib/postgresql/data` |
| `paper_pdfs` | Original uploaded PDFs | `/app/pdfs` |
| `hf_cache` | Downloaded AI models | `/root/.cache/huggingface` |
| `pgadmin-data` | pgAdmin configuration | `/var/lib/pgadmin` |

### Inspect Storage

List Docker volumes.

```bash
docker volume ls
```

Check uploaded PDFs.

```bash
docker compose exec backend ls -lh /app/pdfs
```

Check PDF storage usage.

```bash
docker compose exec backend du -sh /app/pdfs
```

Check downloaded model storage usage.

```bash
docker compose exec backend du -sh /root/.cache/huggingface
```

Check database storage usage.

```bash
docker compose exec db du -sh /var/lib/postgresql/data
```

## Configuration

| Environment Variable | Description | Default |
|---|---|---|
| `DATABASE_URL` | PostgreSQL connection string | Configured by Docker Compose |
| `FASTAPI_URL` | Backend URL used by Next.js | `http://backend:8000` |
| `HF_TOKEN` | Optional Hugging Face access token | Empty |

### pgAdmin Access

The default local development credentials are configured in `compose.yaml`.

| Setting | Value |
|---|---|
| Email | `admin@example.com` |
| Password | `admin` |
| Database Host | `db` |
| Database Port | `5432` |
| Database Name | `paperlens` |
| Database Username | `paperlens` |
| Database Password | `paperlens` |

## Project Structure

```text
PaperLens/
├── backend/
│   ├── migrations/
│   │   └── create_papers_and_passages.sql
│   ├── Dockerfile
│   ├── main.py
│   └── requirements.txt
│
├── frontend/
│   ├── app/
│   │   ├── api/
│   │   │   ├── chat/
│   │   │   └── papers/
│   │   ├── globals.css
│   │   ├── layout.tsx
│   │   ├── page.tsx
│   │   └── typed-answer.tsx
│   ├── public/
│   ├── Dockerfile
│   ├── next.config.ts
│   ├── package.json
│   └── tsconfig.json
│
├── .gitignore
├── compose.yaml
└── README.md
```

## Useful Commands

| Command | Description |
|---|---|
| `docker compose up -d` | Start all services |
| `docker compose up --build -d` | Rebuild and start services |
| `docker compose ps` | Check service status |
| `docker compose logs -f` | Follow all service logs |
| `docker compose logs -f backend` | Follow backend logs |
| `docker compose restart backend` | Restart the backend |
| `docker compose down` | Stop and remove containers while preserving volumes |
| `docker volume ls` | List Docker volumes |

> [!WARNING]
> Running `docker compose down -v` removes the project's named volumes, including uploaded PDFs, database records, embeddings, and cached models.

## AI Models

PaperLens uses two open-weight models from the Qwen3 family.

| Model | Purpose |
|---|---|
| [Qwen3-Embedding-0.6B](https://huggingface.co/Qwen/Qwen3-Embedding-0.6B) | Document and query embeddings |
| [Qwen3-1.7B](https://huggingface.co/Qwen/Qwen3-1.7B) | Evidence-based answer generation |

Both models run locally through the backend. The language model uses CUDA with FP16 precision when available and supports CPU inference with FP32 precision.

## Current Limitations

- PDF uploads are limited to 50 MiB.
- Encrypted PDFs are unsupported.
- Scanned documents require external OCR processing.
- The web interface supports one active paper at a time.
- Retrieval is limited to the five closest passages per query.
- The default Docker Compose configuration requires an NVIDIA GPU.
- Generated answers may contain inaccuracies. Citations allow users to verify claims against the original document.

## Acknowledgements

PaperLens is built using the following open-source projects:

- [Next.js](https://nextjs.org/)
- [FastAPI](https://fastapi.tiangolo.com/)
- [PostgreSQL](https://www.postgresql.org/)
- [pgvector](https://github.com/pgvector/pgvector)
- [Qwen](https://github.com/QwenLM)
- [Hugging Face Transformers](https://github.com/huggingface/transformers)
- [Sentence Transformers](https://www.sbert.net/)
- [PyTorch](https://pytorch.org/)
- [pypdf](https://github.com/py-pdf/pypdf)
- [KaTeX](https://katex.org/)
