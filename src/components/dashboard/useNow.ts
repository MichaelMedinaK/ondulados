"use client";

import { useEffect, useState } from "react";

// Devuelve null hasta montar para que el HTML del servidor y el del cliente coincidan.
export function useNow(intervalMs = 30_000) {
  const [now, setNow] = useState<number | null>(null);
  useEffect(() => {
    setNow(Date.now());
    const id = setInterval(() => setNow(Date.now()), intervalMs);
    return () => clearInterval(id);
  }, [intervalMs]);
  return now;
}
