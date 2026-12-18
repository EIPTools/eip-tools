import Reader from "./reader";
import { getProposalContent, requireProposalReader } from "@/utils/proposalContent.server";

export default async function ProposalPage({ params }: { params: Promise<{ eipOrNo: string }> }) {
  const readerParams = await params;
  const { number } = requireProposalReader("caip", readerParams.eipOrNo);
  const initialContent = await getProposalContent("caip", number).catch(() => undefined);
  return <Reader key={number} params={readerParams} initialContent={initialContent} />;
}
