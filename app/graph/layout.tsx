import type { Metadata } from "next";
import { getBaseUrl, getMetadata } from "@/utils";

const graph = getMetadata({
  pathname: "/graph",
  title: "EIP Dependency Graph | EIP.Tools",
  description:
    "Visualize dependencies between EIPs & ERCs with this interactive graph.",
  images: "https://eip.tools/og/graph.png",
});

export const metadata: Metadata = {
  ...graph,
  twitter: {
    ...graph.twitter,
    site: "@EIPTools",
    card: "player",
    // Next 14 requires a media stream for each player. This iframe is HTML only.
    players: [],
  },
  other: {
    "twitter:player": `${getBaseUrl()}/embed/graph`,
    "twitter:player:width": "800",
    "twitter:player:height": "450",
  },
};

const EIPGraphLayout = ({ children }: { children: React.ReactNode }) => {
  return <>{children}</>;
};

export default EIPGraphLayout;
