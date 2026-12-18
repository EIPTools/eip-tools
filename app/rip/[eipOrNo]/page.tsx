import Reader from "./reader";
import { getProposalContent, requireProposalReader } from "@/utils/proposalContent.server";

export default async function ProposalPage({ params }: { params: Promise<{ eipOrNo: string }> }) {
  const readerParams = await params;
  const { number } = requireProposalReader("rip", readerParams.eipOrNo);
  const initialContent = await getProposalContent("rip", number).catch(() => undefined);
  return <Reader key={number} params={readerParams} initialContent={initialContent} />;
}
