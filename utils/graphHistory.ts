import type { GraphLink } from "@/types";

export function creationDate(value?: string) {
  if (!value || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return;
  const time = Date.parse(value);
  if (Number.isFinite(time) && new Date(time).toISOString().startsWith(value)) return value;
}

export function buildHistory(
  graph: { nodes: { id: string }[]; links: GraphLink[] },
  dates: Record<string, string>
) {
  const groups = new Map<string, { date?: string; nodes: string[]; links: number[] }>();
  const days = new Map<string, string>();
  for (const { id } of graph.nodes) {
    const date = creationDate(dates[id]);
    // Sort missing dates after every ISO day, without inventing a date.
    const key = date ?? "unknown";
    days.set(id, key);
    if (!groups.has(key)) groups.set(key, { date, nodes: [], links: [] });
    groups.get(key)!.nodes.push(id);
  }
  graph.links.forEach(({ source, target }, index) => {
    const a = days.get(source)!;
    const b = days.get(target)!;
    groups.get(a > b ? a : b)!.links.push(index);
  });
  return Array.from(groups.keys()).sort().map(key => groups.get(key)!);
}

export const settleMs = 400;

export function reveal(age: number, reduced: boolean) {
  if (age < 0) return { scale: 0, length: 0 };
  if (reduced || age >= settleMs) return { scale: 1, length: 1 };
  const scale = age < 120
    ? 0.4 + 1.4 * age / 120
    : 1 + 0.8 * ((settleMs - age) / 280) ** 2;
  return { scale, length: Math.max(0, (age - 80) / (settleMs - 80)) };
}
