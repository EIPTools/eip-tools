"use client";

import { Box, Grid } from "@chakra-ui/react";
import { useEffect, useRef, useState } from "react";
import { PageHeading } from "@/components/PageHeading";
import { EIPGraphWrapper } from "@/components/EIPGraphWrapper";

export default function EIPGraphPage() {
  const viewport = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState<{ width: number; height: number }>();

  // ForceGraph otherwise uses the initial window dimensions. Observe the
  // remaining row so wrapped headings and mobile browser chrome count too.
  useEffect(() => {
    const observer = new ResizeObserver(([entry]) => {
      const { width, height } = entry.contentRect;
      if (width && height) setSize({ width: Math.floor(width), height: Math.floor(height) });
    });
    observer.observe(viewport.current!);
    return () => observer.disconnect();
  }, []);

  return (
    <Grid as="main" h="100dvh" templateRows="auto minmax(0, 1fr)" templateColumns="minmax(0, 1fr)">
      <Box as="header" sx={{
        "& > div": { maxW: "none", px: size && (size.width < 640 || size.height < 360) ? 2 : 4 },
        "@media (max-height: 32rem)": {
          "& > div": { pt: 2 },
          "& h1": { fontSize: "lg" },
          "& p": { display: "none" },
        },
      }}>
        <PageHeading
          title="EIP Dependency Graph"
          description="Explore dependencies between EIPs and ERCs. Search a proposal and select a node to read it."
        />
      </Box>
      <Box
        ref={viewport}
        minH={0}
        minW={0}
        sx={{
          // ForceGraph writes inline pixel sizes asynchronously. Fit its
          // surface immediately, even while WebGL is busy on the old frame.
          containerType: "size",
          "& .scene-container, & .scene-container canvas": {
            width: "100% !important",
            height: "100cqh !important",
          },
        }}
      >
        {size && <EIPGraphWrapper {...size} />}
      </Box>
    </Grid>
  );
}
