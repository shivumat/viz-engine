"use client";

/**
 * Attaches the current mood's hero behaviours (marginalia: a pen circles the claim and
 * underlines the evidence) to the server-rendered text inside. Decoration only: the text is
 * complete without JavaScript, and the marks are drawn finished under reduced motion.
 */
import { enhance } from "@shivumat/tokens/moods";
import { useEffect, useRef, type ReactNode } from "react";

export function MoodMarks({ className, children }: { className?: string; children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = ref.current;
    return el ? enhance(el) : undefined;
  }, []);
  return (
    <div ref={ref} className={className}>
      {children}
    </div>
  );
}
