"use client";

import { useEffect, useRef } from "react";

export function BuildStampLog() {
  const logged = useRef(false);
  useEffect(() => {
    if (logged.current) return;
    logged.current = true;
    const sha = process.env.NEXT_PUBLIC_BUILD_SHA?.trim() || "dev";
    console.info("[quoteflow] build", sha);
  }, []);
  return null;
}