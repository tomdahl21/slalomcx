import type { Block } from "@/lib/schema";

const LABELS: Record<Block["type"], string> = {
  statement: "Statement",
  work: "Project",
  portrait: "Portrait",
  media: "Images",
  object: "Object",
  askMe: "Ask me about",
  currently: "Currently",
  colleagueNote: "Note from a colleague",
  whyHere: "Why here",
  sketch: "Sketch",
  elsewhere: "Links",
};
export const blockLabel = (b: Block) => LABELS[b.type];
