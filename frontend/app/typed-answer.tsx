"use client";

import { useEffect, useMemo, useState } from "react";
import Markdown from "react-markdown";
import rehypeKatex from "rehype-katex";
import remarkMath from "remark-math";
import "katex/dist/katex.min.css";

const characterInterval = 18;

export default function TypedAnswer({ answer }: { answer: string }) {
  const characters = useMemo(
    () => Array.from(new Intl.Segmenter().segment(answer), ({ segment }) => segment),
    [answer],
  );
  const [visibleCount, setVisibleCount] = useState(0);
  const complete = visibleCount >= characters.length;

  useEffect(() => {
    if (complete) return;

    const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
    let count = 0;
    const interval = window.setInterval(() => {
      count = motion.matches ? characters.length : count + 1;
      setVisibleCount(count);
      if (count >= characters.length) window.clearInterval(interval);
    }, characterInterval);

    return () => window.clearInterval(interval);
  }, [characters.length, complete]);

  return (
    <>
      {!complete && (
        <button type="button" onClick={() => setVisibleCount(characters.length)}>
          Show full answer
        </button>
      )}
      <div className="answer-markdown" inert={!complete}>
        <Markdown skipHtml remarkPlugins={[remarkMath]} rehypePlugins={[rehypeKatex]}>
          {complete ? answer : characters.slice(0, visibleCount).join("")}
        </Markdown>
      </div>
    </>
  );
}
