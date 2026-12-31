"use client";

import { useEffect, useRef, useState, type SubmitEvent } from "react";
import TypedAnswer from "./typed-answer";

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
    <main className="workspace">
      <header className="workspace-header">
        <h1>PaperLens</h1>
        <p>Ask questions about research papers and follow answers back to the source.</p>
      </header>

      <div className="workspace-grid">
        <aside className="panel library" aria-labelledby="library-title">
          <h2 id="library-title">Paper library</h2>
          <div className="field">
            <label htmlFor="paperId">Active paper</label>
            <select
              id="paperId"
              value={selectedPaperId}
              onChange={(event) => selectPaper(event.target.value)}
              disabled={loadingPapers || papers.length === 0}
            >
              <option value="" disabled>
                {loadingPapers ? "Loading papers…" : papers.length ? "Choose a paper" : "No papers available"}
              </option>
              {papers.map((paper) => (
                <option key={paper.paper_id} value={paper.paper_id}>
                  {paper.filename}
                </option>
              ))}
            </select>
          </div>
          {listError && <p role="alert">{listError}</p>}
          {!loadingPapers && !listError && papers.length === 0 && (
            <p className="muted">Upload a PDF to get started.</p>
          )}

          <form className="upload-form" onSubmit={handleUpload}>
            <div className="field">
              <label htmlFor="file">Add a PDF</label>
              <input id="file" name="file" type="file" accept=".pdf" required />
            </div>
            <button type="submit" disabled={uploading || loadingPapers}>
              {uploading ? "Processing PDF…" : "Upload PDF"}
            </button>
          </form>
          {uploadError && <p role="alert">{uploadError}</p>}
          {uploadedPaper && (
            <p className="muted" role="status">
              Uploaded {uploadedPaper.filename} · {uploadedPaper.passages_count} passages
            </p>
          )}
        </aside>

        <div className="research-tools">
          <section className="panel" aria-labelledby="ask-title">
            <h2 id="ask-title">Ask about the paper</h2>
            <form className="query-form" onSubmit={handleChat}>
              <div className="field">
                <label htmlFor="chatQuery">Question</label>
                <input id="chatQuery" name="query" placeholder="What did the authors find?" required />
              </div>
              <button className="primary" type="submit" disabled={!selectedPaperId || chatting}>
                {chatting ? "Asking…" : "Ask question"}
              </button>
            </form>
            {chatError && <p role="alert">{chatError}</p>}
            {chatResponse && (
              <div className="result" aria-live="polite">
                <h3>{chatResponse.status === "insufficient_evidence" ? "Insufficient evidence" : "Answer"}</h3>
                <TypedAnswer answer={chatResponse.answer} />
                {chatResponse.citations.length > 0 && (
                  <>
                    <h4>Sources</h4>
                    <ul className="sources">
                      {chatResponse.citations.map((citation) => (
                        <li key={citation.number}>
                          <a
                            href={`/api/papers/${citation.paper_id}/pdf#page=${citation.page_number}`}
                            target="_blank"
                            rel="noopener noreferrer"
                          >
                            [{citation.number}] {citation.filename}, page {citation.page_number}
                          </a>
                        </li>
                      ))}
                    </ul>
                  </>
                )}
              </div>
            )}
          </section>

          <section className="panel" aria-labelledby="search-title">
            <h2 id="search-title">Find passages</h2>
            <form className="query-form" onSubmit={handleSearch}>
              <div className="field">
                <label htmlFor="query">Topic or phrase</label>
                <input id="query" name="query" placeholder="e.g. sample selection criteria" required />
              </div>
              <button type="submit" disabled={!selectedPaperId || searching}>
                {searching ? "Searching…" : "Search passages"}
              </button>
            </form>
            {searchError && <p role="alert">{searchError}</p>}
            {hasSearched && matches.length === 0 && <p role="status">No passages found.</p>}
            {matches.length > 0 && (
              <ul className="result passages" aria-label="Matching passages">
                {matches.map((match) => (
                  <li key={`${match.page_number}-${match.chunk_index}`}>
                    <p className="muted">Page {match.page_number} · Distance {match.cosine_distance.toFixed(3)}</p>
                    <p className="excerpt">{match.content}</p>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      </div>
    </main>
  );
}
