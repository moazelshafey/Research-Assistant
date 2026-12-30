"use client";

import { useState, type SubmitEvent } from "react";

type PassageMatch = {
  page_number: number;
  chunk_index: number;
  content: string;
  cosine_distance: number;
};

type UploadPaper = {
  paper_id: number;
  filename: string;
  passages_count: number;
}

export default function Home() {
  const [paper, setPaper] = useState<UploadPaper | null>(null);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState("");
  const [matches, setMatches] = useState<PassageMatch[]>([]);
  const [searching, setSearching] = useState(false);

  async function handleUpload(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    const formData = new FormData(event.currentTarget);

    setUploading(true);
    setError("");
    setPaper(null);

    try {
      const response = await fetch("/api/papers", {
        method: "POST",
        body: formData,
      });

      if (!response.ok) {
        throw new Error(`Upload failed with status ${response.status}`);
      }

      const uploadPaper: UploadPaper = await response.json();
      setPaper(uploadPaper);

    } catch (err) {
      setError((err as Error).message);
    } finally {
      setUploading(false);
    }
  }
  async function handleSearch(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();

    const formData = new FormData(event.currentTarget);
    const paperId = String(formData.get("paperId") ?? "").trim();
    const query = String(formData.get("query") ?? "").trim();

    if (!/^[1-9]\d*$/.test(paperId) || !query) {
      setError("Enter a positive paper ID and a question.");
      return;
    }

    setSearching(true);
    setError("");
    setMatches([]);

    try {
      const response = await fetch(`/api/papers/${paperId}/search`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ query }),
      });

      if (!response.ok) {
        throw new Error(`Search failed (${response.status}).`);
      }

      const result = await response.json();
      setMatches(result.results);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Search failed.");
    } finally {
      setSearching(false);
    }
  }

  return (
    <main>
      <h1>PaperLens</h1>

      <form onSubmit={handleUpload}>
        <label htmlFor="file">Choose a PDF</label>
        <input id="file" name="file" type="file" accept=".pdf" required />
        <button type="submit" disabled={uploading}>
          {uploading ? "Uploading and processing…" : "Upload PDF"}
        </button>
      </form>

      {error && <p role="alert">{error}</p>}

      {paper && (
        <p>
          {paper.filename} · Paper {paper.paper_id} · {paper.passages_count} passages
        </p>
      )}
    <form key={paper?.paper_id ?? "search"} onSubmit={handleSearch}>
      <label htmlFor="paperId">Paper ID</label>
      <input
        id="paperId"
        name="paperId"
        type="number"
        min={1}
        step={1}
        defaultValue={paper?.paper_id}
        required
      />

      <label htmlFor="query">Ask about this paper</label>
      <input id="query" name="query" required />

      <button type="submit" disabled={searching}>
        {searching ? "Searching…" : "Search"}
      </button>
    </form>

    <ul>
      {matches.map((match) => (
        <li key={`${match.page_number}-${match.chunk_index}`}>
          <p>Page {match.page_number} · Distance {match.cosine_distance.toFixed(3)}</p>
          <p>{match.content}</p>
        </li>
      ))}
    </ul>     
    </main>
  );
}


