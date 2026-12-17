"use client";

import dynamic from "next/dynamic";
import { EIPGraphErrorBoundary } from "./EIPGraphErrorBoundary";

// Dynamically import EIPGraph with ssr disabled
const EIPGraph = dynamic(() => import("./EIPGraph"), {
  ssr: false,
});

export const EIPGraphWrapper = ({
  isEmbedded = false,
  isPlayer = false,
  height,
  width,
}: {
  isEmbedded?: boolean;
  isPlayer?: boolean;
  height?: number;
  width?: number;
}) => {
  return (
    <EIPGraphErrorBoundary isEmbedded={isEmbedded}>
      <EIPGraph isEmbedded={isEmbedded} isPlayer={isPlayer} height={height} width={width} />
    </EIPGraphErrorBoundary>
  );
};
