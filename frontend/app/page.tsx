"use client";

import { useEffect, useRef, useState, type SubmitEvent } from "react";

type Paper = {
  paper_id: number;
  filename: string;
};

type UploadedPaper = Paper & {
  passages_count: number;
};

type PassageMatch = {
  page_number: number;
  chunk_index: number;
  content: string;
  cosine_distance: number;
};

type Citations = {
  number: number;
  paper_id: number;
  passage_id: number;
  filename: string;
  page_number: number;
};

type ChatResponse = {
  status: "answered" | "insufficient_evidence";
  answer: string;
  citations: Citations[];
};

export default function Home() {
  const [papers, setPapers] = useState<Paper[]>([]);
  const [selectedPaperId, setSelectedPaperId] = useState("");
  const [uploadedPaper, setUploadedPaper] = useState<UploadedPaper | null>(
    null,
  );
  const [loadingPapers, setLoadingPapers] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [searching, setSearching] = useState(false);
  const [chatting, setChatting] = useState(false);
  const [matches, setMatches] = useState<PassageMatch[]>([]);
  const [chatResponse, setChatResponse] = useState<ChatResponse | null>(null);
  const [hasSearched, setHasSearched] = useState(false);
  const [listError, setListError] = useState("");
  const [uploadError, setUploadError] = useState("");
  const [searchError, setSearchError] = useState("");
  const [chatError, setChatError] = useState("");
  const activeSearch = useRef<AbortController | null>(null);
  const activeChat = useRef<AbortController | null>(null);

  useEffect(() => {
    const controller = new AbortController();

    async function loadPapers() {
      try {
        const response = await fetch("/api/papers", {
          signal: controller.signal,
          cache: "no-store",
        });

        if (!response.ok) {
          throw new Error(`Could not load papers (${response.status}).`);
        }

        const data: { papers: Paper[] } = await response.json();

        if (!controller.signal.aborted) {
          setPapers(data.papers);
        }
      } catch (error) {
        if (!controller.signal.aborted) {
          setListError(
            error instanceof Error ? error.message : "Could not load papers.",
          );
        }
      } finally {
        if (!controller.signal.aborted) {
          setLoadingPapers(false);
        }
      }
    }

    void loadPapers();

    return () => {
      controller.abort();
      activeSearch.current?.abort();
      activeSearch.current = null;
      activeChat.current?.abort();
      activeChat.current = null;
    };
  }, []);

  function selectPaper(paperId: string) {
    if (paperId === selectedPaperId) return;

    activeSearch.current?.abort();
    activeSearch.current = null;
    activeChat.current?.abort();
    activeChat.current = null;

    setSelectedPaperId(paperId);
    setMatches([]);
    setHasSearched(false);
    setSearching(false);
    setSearchError("");
    setChatResponse(null);
    setChatError("");
    setChatting(false);
  }

  async function handleUpload(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;

    setUploading(true);
    setUploadedPaper(null);
    setUploadError("");

    try {
      const response = await fetch("/api/papers", {
        method: "POST",
        body: new FormData(form),
      });

      if (!response.ok) {
        throw new Error(`Upload failed (${response.status}).`);
      }

      const paper: UploadedPaper = await response.json();

      setPapers((currentPapers) => [
        { paper_id: paper.paper_id, filename: paper.filename },
        ...currentPapers,
      ]);
      setUploadedPaper(paper);
      selectPaper(String(paper.paper_id));
      form.reset();
    } catch (error) {
      setUploadError(error instanceof Error ? error.message : "Upload failed.");
    } finally {
      setUploading(false);
    }
  }

  async function handleSearch(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();

    const formData = new FormData(event.currentTarget);
    const query = String(formData.get("query") ?? "").trim();

    if (!selectedPaperId || !query) {
      setSearchError("Choose a paper and enter a question.");
      return;
    }

    activeSearch.current?.abort();
    const controller = new AbortController();
    activeSearch.current = controller;

    setSearching(true);
    setSearchError("");
    setMatches([]);
    setHasSearched(false);

    try {
      const response = await fetch(
        `/api/papers/${encodeURIComponent(selectedPaperId)}/search`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ query }),
          signal: controller.signal,
        },
      );

      if (!response.ok) {
        throw new Error(`Search failed (${response.status}).`);
      }

      const data: { results: PassageMatch[] } = await response.json();

      if (activeSearch.current === controller) {
        setMatches(data.results);
        setHasSearched(true);
      }
    } catch (error) {
      if (activeSearch.current === controller) {
        setSearchError(
          error instanceof Error ? error.message : "Search failed.",
        );
      }
    } finally {
      if (activeSearch.current === controller) {
        activeSearch.current = null;
        setSearching(false);
      }
    }
  }

  async function handleChat(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();

    const formData = new FormData(event.currentTarget);
    const query = String(formData.get("query") ?? "").trim();

    if (!selectedPaperId || !query) {
      setChatError("Choose a paper and enter a question.");
      return;
    }

    activeChat.current?.abort();
    const controller = new AbortController();
    activeChat.current = controller;

    setChatting(true);
    setChatError("");
    setChatResponse(null);

    try {
      const response = await fetch(`/api/chat`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ query, paper_ids: [Number(selectedPaperId)] }),
        signal: controller.signal,
      });

      if (!response.ok) {
        throw new Error(`Chat failed (${response.status}).`);
      }

      const data: ChatResponse = await response.json();

      if (activeChat.current === controller) {
        setChatResponse(data);
      }
    } catch (error) {
      if (activeChat.current === controller) {
        setChatError(error instanceof Error ? error.message : "Chat failed");
      }
    } finally {
      if (activeChat.current === controller) {
        activeChat.current = null;
        setChatting(false);
      }
    }
  }

  return (
    <main>
      <h1>PaperLens</h1>

      <form onSubmit={handleUpload}>
        <label htmlFor="file">Choose a PDF</label>
        <input id="file" name="file" type="file" accept=".pdf" required />
        <button type="submit" disabled={uploading || loadingPapers}>
          {uploading ? "Uploading and processing…" : "Upload PDF"}
        </button>
      </form>

      {uploadError && <p role="alert">{uploadError}</p>}

      {uploadedPaper && (
        <p role="status">
          Uploaded {uploadedPaper.filename} · {uploadedPaper.passages_count}{" "}
          passages
        </p>
      )}

      {listError && <p role="alert">{listError}</p>}

      <form onSubmit={handleSearch}>
        <label htmlFor="paperId">Paper</label>
        <select
          id="paperId"
          name="paperId"
          value={selectedPaperId}
          onChange={(event) => selectPaper(event.target.value)}
          disabled={loadingPapers || papers.length === 0}
          required
        >
          <option value="" disabled>
            {loadingPapers ? "Loading papers…" : "Choose a paper"}
          </option>

          {papers.map((paper) => (
            <option key={paper.paper_id} value={paper.paper_id}>
              {paper.filename}
            </option>
          ))}
        </select>

        <label htmlFor="query">Ask about this paper</label>
        <input id="query" name="query" required />

        <button type="submit" disabled={!selectedPaperId || searching}>
          {searching ? "Searching…" : "Search"}
        </button>
      </form>

      {searchError && <p role="alert">{searchError}</p>}

      {hasSearched && matches.length === 0 && (
        <p role="status">No passages found.</p>
      )}

      {matches.length > 0 && (
        <ul>
          {matches.map((match) => (
            <li key={`${match.page_number}-${match.chunk_index}`}>
              <p>
                Page {match.page_number} · Distance{" "}
                {match.cosine_distance.toFixed(3)}
              </p>
              <p>{match.content}</p>
            </li>
          ))}
        </ul>
      )}

      <form onSubmit={handleChat}>
        <label htmlFor="chatPaperId">Paper</label>
        <select
          id="chatPaperId"
          name="paperId"
          value={selectedPaperId}
          onChange={(event) => selectPaper(event.target.value)}
          disabled={loadingPapers || papers.length === 0}
          required
        >
          <option value="" disabled>
            {loadingPapers ? "Loading papers…" : "Choose a paper"}
          </option>

          {papers.map((paper) => (
            <option key={paper.paper_id} value={paper.paper_id}>
              {paper.filename}
            </option>
          ))}
        </select>

        <label htmlFor="chatQuery">Ask about this paper</label>
        <input id="chatQuery" name="query" required />

        <button type="submit" disabled={!selectedPaperId || chatting}>
          {chatting ? "Asking…" : "Ask"}
        </button>
      </form>

      {chatError && <p role="alert">{chatError}</p>}

      {chatResponse && (
        <section>
          <h2>Answer</h2>
          <p style={{ whiteSpace: "pre-wrap" }}>{chatResponse.answer}</p>

          {chatResponse.citations.length > 0 && (
            <>
              <h3>Sources</h3>
              <ul>
                {chatResponse.citations.map((citation) => (
                  <li key={citation.number}>
                    <a
                      href={`/api/papers/${citation.paper_id}/pdf#page=${citation.page_number}`}
                      target="_blank"
                      rel="noopener noreferrer"
                    >
                      [{citation.number}] {citation.filename}, page{" "}
                      {citation.page_number}
                    </a>
                  </li>
                ))}
              </ul>
            </>
          )}
        </section>
      )}
    </main>
  );
}
