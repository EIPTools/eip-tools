import { getProposalContent, requireProposalReader } from "@/utils/proposalContent.server";
import { Layout } from "@/components/Layout";
import {
  convertMetadataToJson,
  extractMetadata,
  getMetadata,
  getBaseUrl,
} from "@/utils";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ eipOrNo: string }>;
}) {
  const { eipOrNo } = await params;
  const { number: eipNo, proposal: validEIPData } = requireProposalReader("rip", eipOrNo);

  const content = await getProposalContent("rip", eipNo).catch(() => null);
  const eipMarkdownRes = content?.markdown ?? "";
  const { metadata } = extractMetadata(eipMarkdownRes);
  const metadataJson = convertMetadataToJson(metadata);

  const imageUrl = `${getBaseUrl()}/api/og?eipNo=${eipNo}&type=RIP`;
  const postUrl = `${getBaseUrl()}/api/frame/home`;

  const generated = getMetadata({
    title: `RIP-${eipNo}: ${validEIPData.title} | EIP.tools`,
    pathname: `/rip/${eipNo.replace(/^0+(?=\d)/, "")}`,
    description: metadataJson.description || `RIP-${eipNo}: ${validEIPData.title}. Read the proposal, its status and dependencies on EIP.tools.`,
    images: imageUrl,
  });

  return {
    ...generated,
    other: {
      "fc:frame": "vNext",
      "fc:frame:image": imageUrl,
      "fc:frame:post_url": postUrl,
      "fc:frame:input:text": "Enter EIP/ERC No",
      "fc:frame:button:1": "Search 🔎",
      "fc:frame:button:2": `📙 RIP-${eipNo}`,
      "fc:frame:button:2:action": "link",
      "fc:frame:button:2:target": `${getBaseUrl()}/rip/${eipNo}`,
      "of:version": "vNext",
      "of:accepts:anonymous": "true",
      "of:image": imageUrl,
      "of:post_url": postUrl,
      "of:input:text": "Enter EIP/ERC No",
      "of:button:1": "Search 🔎",
      "of:button:2": `📙 RIP-${eipNo}`,
      "of:button:2:action": "link",
      "of:button:2:target": `${getBaseUrl()}/rip/${eipNo}`,
    },
  };
}

export default async function EIPLayout({ children, params }: { children: React.ReactNode; params: Promise<{ eipOrNo: string }> }) {
  requireProposalReader("rip", (await params).eipOrNo);
  return <Layout>{children}</Layout>;
}
