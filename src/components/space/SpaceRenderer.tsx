import type { CSSProperties, ReactNode } from "react";
import type { Block, Media } from "@/lib/schema";
import { hash } from "@/lib/color";
import { useMediaQuery } from "@/lib/motion";
import { Statement } from "@/components/blocks/Statement";
import { Portrait } from "@/components/blocks/Portrait";
import { WorkCard } from "@/components/blocks/WorkCard";
import { ObjectBlock } from "@/components/blocks/ObjectBlock";
import { AskMe, ColleagueNote, Currently, Elsewhere, WhyHere } from "@/components/blocks/small";
import { MediaView } from "@/components/media/treatments";
import { useFloorNav } from "@/components/floor/context";
import type { PanelData } from "@/components/floor/data";
import { EditHandle, type LayoutKind } from "@/components/editor/EditHandle";
import { useBlockFlip } from "@/components/editor/flip";

/**
 * Layer 0. Draws a person's blocks from their stored layout. The same renderer serves view and edit
 * mode: editing only adds a handle over each block, the blocks themselves don't change.
 */
export function SpaceRenderer({ data, editing = false }: { data: PanelData; editing?: boolean }) {
  const { space } = data;
  const narrow = useMediaQuery("(max-width: 640px)");
  const blocks = space.blocks;
  useBlockFlip(
    editing,
    blocks.map((b) => `${b.id}:${b.pos ? `${b.pos.col},${b.pos.row},${b.pos.w},${b.pos.h}` : ""}`).join("|"),
  );

  if (blocks.length === 0) {
    return (
      <div className="flex h-full items-center justify-center p-[6cqw]">
        <p className="statement text-[4cqw] opacity-60">Nothing here yet. Add a block.</p>
      </div>
    );
  }

  if (narrow) {
    const ordered =
      space.placement === "free"
        ? [...blocks].sort((a, b) => (a.pos!.row - b.pos!.row) * 100 + (a.pos!.col - b.pos!.col))
        : blocks;
    return (
      <div className="flex flex-col gap-4 p-5 pb-16">
        {ordered.map((b, i) => (
          <Shell key={b.id} b={b} i={i} className={mobileHeight(b)} editing={editing} layout="column">
            <BlockView b={b} data={data} first={i === firstStatement(ordered)} />
          </Shell>
        ))}
      </div>
    );
  }

  if (space.placement === "free") {
    return (
      <div
        // 24 rows at 7cqh: a scrapbook is taller than the panel, so it scrolls like a real one.
        className="relative grid p-[3cqw]"
        style={{
          gridTemplateColumns: "repeat(12, minmax(0, 1fr))",
          gridTemplateRows: "repeat(24, 7cqh)",
          gap: "0.8cqw",
        }}
      >
        {blocks.map((b, i) => {
          const p = b.pos!;
          return (
            <Shell
              key={b.id}
              b={b}
              i={i}
              editing={editing}
              layout="free"
              style={{
                gridColumn: `${p.col + 1} / span ${p.w}`,
                gridRow: `${p.row + 1} / span ${p.h}`,
                zIndex: p.z ?? 0,
                rotate: `${((hash(b.id) % 7) - 3) * 0.6}deg`,
              }}
            >
              <BlockView b={b} data={data} first={i === firstStatement(blocks)} />
            </Shell>
          );
        })}
      </div>
    );
  }

  // A single statement fills the room.
  if (blocks.length <= 2 && blocks.every((b) => b.type === "statement" || b.type === "currently")) {
    return (
      <div className="flex h-full flex-col justify-center gap-6 p-[6cqw]">
        {blocks.map((b, i) => (
          <Shell key={b.id} b={b} i={i} editing={editing} layout="hero">
            {b.type === "statement" ? (
              <Statement text={b.text} size="hero" strength={1.4} />
            ) : (
              <BlockView b={b} data={data} first={false} />
            )}
          </Shell>
        ))}
      </div>
    );
  }

  const first = firstStatement(blocks);
  return (
    <div
      className="bench grid p-[3cqw]"
      style={{
        gridTemplateColumns: "repeat(12, minmax(0, 1fr))",
        gridAutoRows: "minmax(clamp(96px, 15cqh, 210px), auto)",
        gridAutoFlow: "row dense",
        gap: "1.6cqw",
      }}
    >
      {blocks.map((b, i) => (
        <Shell key={b.id} b={b} i={i} style={span(b, data, i === first)} editing={editing} layout="bench">
          <BlockView b={b} data={data} first={i === first} />
        </Shell>
      ))}
    </div>
  );
}

function firstStatement(blocks: Block[]) {
  return blocks.findIndex((b) => b.type === "statement");
}

/** How much room each block type gets on the bench. Media and work get the most: they're the point. */
function span(b: Block, data: PanelData, headline: boolean): CSSProperties {
  const s = (c: number, r: number) => ({ gridColumn: `span ${c}`, gridRow: `span ${r}` });
  switch (b.type) {
    case "statement":
      return headline ? s(8, 2) : s(6, 1);
    case "portrait":
      return s(4, 2);
    case "media":
      return b.mediaIds.length > 0 ? s(7, 3) : s(4, 2);
    case "work": {
      const w = data.works.find((x) => x.id === b.workId);
      return w && w.mediaIds.length > 0 ? s(6, 3) : s(4, 2);
    }
    case "whyHere":
      return b.text.length > 200 ? s(6, 2) : s(4, 2);
    case "colleagueNote":
      return s(4, 1);
    case "askMe":
      return s(4, 1);
    case "currently":
      return s(4, 1);
    case "object":
      return s(2, 2);
    case "elsewhere":
      return s(4, 1);
    default:
      return s(4, 1);
  }
}

function mobileHeight(b: Block): string {
  if (b.type === "media" || b.type === "portrait") return "aspect-[4/5] w-full";
  if (b.type === "work") return "h-[480px]";
  if (b.type === "object") return "h-48";
  return "";
}

/**
 * Wraps every block. The outer element carries scroll-linked parallax (each block at its own
 * depth), the inner one an ambient bob. Separate elements so the transforms never fight.
 */
function Shell({
  b,
  i,
  children,
  style,
  className = "",
  editing = false,
  layout,
}: {
  b: Block;
  i: number;
  children: ReactNode;
  style?: CSSProperties;
  className?: string;
  editing?: boolean;
  layout: LayoutKind;
}) {
  const h = hash(b.id);
  const depth = 0.25 + (h % 70) / 100;
  return (
    <div
      className={`block-shell min-h-0 min-w-0 ${className}`}
      style={{ ...style, ["--i" as string]: i, ["--depth" as string]: depth }}
      data-block={b.type}
      data-id={b.id}
    >
      <div
        className="block-bob h-full w-full"
        style={{ animationDelay: `${-(h % 5000) / 1000}s`, animationDuration: `${6 + (h % 4)}s` }}
      >
        <div className={`block-surface h-full w-full ${surfaceClass(b)}`}>{children}</div>
      </div>
      {editing && <EditHandle b={b} layout={layout} />}
    </div>
  );
}

function surfaceClass(b: Block): string {
  switch (b.type) {
    case "whyHere":
    case "askMe":
    case "elsewhere":
    case "currently":
      return "surface-soft";
    case "work":
    case "media":
    case "portrait":
      return "surface-media";
    default:
      return "";
  }
}

function BlockView({ b, data, first }: { b: Block; data: PanelData; first: boolean }) {
  const nav = useFloorNav();
  const m = (id: string) => data.media.get(id);
  switch (b.type) {
    case "statement":
      return <Statement text={b.text} size={first ? "auto" : "auto"} strength={first ? 1 : 0.6} />;
    case "portrait":
      return <Portrait media={m(b.mediaId)} name={data.person.displayName} alt={b.alt} />;
    case "media": {
      const items = b.mediaIds.map(m).filter((x): x is Media => !!x);
      return <MediaView items={items} treatment={b.treatment.id} caption={b.caption} />;
    }
    case "work": {
      const w = data.works.find((x) => x.id === b.workId);
      return w ? <WorkCard work={w} media={[...data.media.values()]} /> : null;
    }
    case "object":
      return <ObjectBlock media={m(b.mediaId)} alt={b.alt} />;
    case "askMe":
      return <AskMe chips={b.chips} />;
    case "currently":
      return <Currently text={b.text} />;
    case "colleagueNote":
      return <ColleagueNote from={b.fromPersonId} text={b.text} />;
    case "whyHere":
      return <WhyHere promptId={b.promptId} text={b.text} />;
    case "elsewhere":
      return <Elsewhere links={b.links} />;
    case "sketch":
      return null;
    default:
      void nav;
      return null;
  }
}
