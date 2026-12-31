BEGIN;


CREATE TABLE IF NOT EXISTS papers(
    id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    filename text NOT NULL,
    created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS passages (
    id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    paper_id bigint NOT NULL REFERENCES papers(id) ON DELETE CASCADE,
    page_number integer NOT NULL CHECK (page_number > 0),
    chunk_index integer NOT NULL CHECK (chunk_index >= 0),
    content text NOT NULL CHECK (btrim(content) <> ''),
    embedding vector(1024) NOT NULL,
    UNIQUE(paper_id, page_number, chunk_index)
);

COMMIT;