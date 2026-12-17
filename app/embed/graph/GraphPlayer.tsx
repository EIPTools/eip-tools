"use client";

import { useEffect, useState } from "react";
import { EIPGraphWrapper } from "@/components/EIPGraphWrapper";

export function GraphPlayer() {
  const [size, setSize] = useState<{ width: number; height: number }>();

  useEffect(() => {
    const resize = () => setSize({ width: window.innerWidth, height: window.innerHeight });
    resize();
    window.addEventListener("resize", resize);
    return () => window.removeEventListener("resize", resize);
  }, []);

  return (
    <main
      aria-label="EIP dependency graph"
      style={{ height: "100dvh", overflow: "auto", background: "#0A0A0B" }}
    >
      {size && <EIPGraphWrapper isEmbedded isPlayer {...size} />}
    </main>
  );
}
