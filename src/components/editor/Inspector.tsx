import { useId, useRef, useState, type ReactNode } from "react";
import type { Block, Media, Theme, Work } from "@/lib/schema";
import { PROMPTS } from "@/content/prompts";
import { PALETTES, PALETTE_IDS, TYPE_PAIRINGS, TYPE_PAIRING_IDS, type PaletteId } from "@/lib/theme/palettes";
import { STARTER_THEMES, type StarterId } from "@/lib/theme/starters";
import { AA_TEXT, contrastRatio } from "@/lib/theme/contrast";
import { mix } from "@/lib/color";
import { Artwork } from "@/components/media/Artwork";
import { swatchFor } from "@/components/media/palette";

const THUMB = { bg: "#E9E7E2", fg: "#1D1D1F", accent: "#0C62FB" };
import { useFloorNav } from "@/components/floor/context";
import { useEditor, uid } from "./EditorContext";
import { blockLabel } from "./labels";

/** The drawer on the right. Block settings or the theme, never both at once. */
export function Inspector() {
  const ed = useEditor();
  const nav = useFloorNav();
  const tab = ed.selected === "theme" ? "theme" : "block";
  const block = ed.data?.space.blocks.find((b) => b.id === ed.selected);
  const state = ed.data?.space.state;
  if (!ed.data) return null;

  return (
    <aside className="drawer" aria-label="Edit your space">
      <div className="drawer-tabs" role="tablist" aria-label="What to change">
        <button type="button" role="tab" aria-selected={tab === "block"} onClick={() => ed.select(block?.id ?? null)}>
          Blocks
        </button>
        <button type="button" role="tab" aria-selected={tab === "theme"} onClick={() => ed.select("theme")}>
          Theme
        </button>
      </div>

      <div className="drawer-body">
        {state === "in_review" && (
          <p className="drawer-banner">Sent. A curator will look at it. You can keep editing.</p>
        )}
        {state === "changes_requested" && (
          <div className="drawer-banner">
            <p>
              A few notes from {ed.note ? (nav.nameOf(ed.note.from) ?? "a curator") : "a curator"}. Nothing is wrong,
              they just want it right.
            </p>
            {ed.note && <p className="drawer-quote">{ed.note.text}</p>}
          </div>
        )}
        {ed.issues.length > 0 && <Issues />}
        {ed.notice && (
          <p className="drawer-error" role="alert">
            {ed.notice}
          </p>
        )}

        {tab === "theme" ? (
          <ThemeForm />
        ) : ed.selected === "new-work" ? (
          <WorkForm key="new" />
        ) : block ? (
          <BlockForm key={block.id} block={block} />
        ) : (
          <BlockList />
        )}
      </div>
    </aside>
  );
}

function Issues() {
  const ed = useEditor();
  return (
    <div className="drawer-error" role="alert">
      <p className="font-semibold">Before it can go out:</p>
      <ul className="mt-2 flex flex-col gap-2">
        {ed.issues.map((i, n) => (
          <li key={n} className="flex items-start justify-between gap-3">
            <span>{sentence(i.message)}</span>
            {i.blockId && (
              <button type="button" className="ed-link shrink-0" onClick={() => ed.select(i.blockId!)}>
                Show me
              </button>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}

const sentence = (s: string) => s.charAt(0).toUpperCase() + s.slice(1) + (/[.!?]$/.test(s) ? "" : ".");

function BlockList() {
  const ed = useEditor();
  const blocks = ed.data!.space.blocks;
  const guide = blocks.length <= 2 && (
    <div className="drawer-banner mt-4">
      <p>New here? The guide gets you from nothing to a panel in about ten minutes.</p>
      <button type="button" className="ed-link mt-2" onClick={() => ed.setGuide(0)}>
        Start the guide
      </button>
    </div>
  );
  if (!blocks.length)
    return (
      <>
        <p className="drawer-hint">Nothing here yet. Add a block.</p>
        {guide}
      </>
    );
  return (
    <>
      <Layout />
      <p className="drawer-hint">Pick a block on the panel to change it, or add one from the bar at the bottom.</p>
      <ol className="mt-4 flex flex-col gap-1">
        {blocks.map((b) => (
          <li key={b.id}>
            <button type="button" className="ed-row" onClick={() => ed.select(b.id)}>
              <span className="font-medium">{blockLabel(b)}</span>
              <span className="ed-dim truncate">{summary(b, ed.data!.works)}</span>
            </button>
          </li>
        ))}
      </ol>
      {guide}
    </>
  );
}

function Layout() {
  const ed = useEditor();
  const placement = ed.data!.space.placement;
  return (
    <div className="mb-5">
      <Segmented
        label="Layout"
        value={placement}
        options={[
          ["stack", "In order"],
          ["free", "Free"],
        ]}
        onChange={(v) => ed.setPlacement(v)}
      />
      <p className="drawer-hint mt-2">
        {placement === "stack"
          ? "Blocks flow in order. Drag one to move it, or pick it and use Alt and the arrow keys."
          : "Drag blocks anywhere on the grid, and drag the corner to resize. With the keyboard, pick a block and use the arrow keys, with Shift to resize. Phones show them top to bottom."}
      </p>
    </div>
  );
}

function summary(b: Block, works: Work[]): string {
  switch (b.type) {
    case "statement":
    case "currently":
    case "whyHere":
    case "colleagueNote":
      return b.text;
    case "work":
      return works.find((w) => w.id === b.workId)?.title ?? "";
    case "askMe":
      return b.chips.join(", ");
    case "media":
      return `${b.mediaIds.length} ${b.mediaIds.length === 1 ? "image" : "images"}`;
    case "elsewhere":
      return b.links.map((l) => l.label).join(", ");
    default:
      return "";
  }
}

/* ------------------------------------------------------------------------------------------------ */

function BlockForm({ block: b }: { block: Block }) {
  const ed = useEditor();
  const set = (next: Block) => ed.updateBlock(b.id, next);
  const i = ed.data!.space.blocks.findIndex((x) => x.id === b.id);
  const n = ed.data!.space.blocks.length;
  const stack = ed.data!.space.placement === "stack";

  return (
    <div className="flex flex-col gap-5">
      <div className="flex items-center justify-between gap-3">
        <button type="button" className="ed-link" onClick={() => ed.select(null)}>
          ← All blocks
        </button>
        <div className="flex gap-1">
          {stack && (
            <>
              <button type="button" className="ed-icon" disabled={i === 0} onClick={() => ed.moveBlock(b.id, -1)}>
                Move earlier
              </button>
              <button type="button" className="ed-icon" disabled={i === n - 1} onClick={() => ed.moveBlock(b.id, 1)}>
                Move later
              </button>
            </>
          )}
        </div>
      </div>
      <h2 className="ed-h">{blockLabel(b)}</h2>
      {fields(b, set)}
      {b.type !== "colleagueNote" && (
        <button type="button" className="ed-danger self-start" onClick={() => ed.removeBlock(b.id)}>
          Remove this block
        </button>
      )}
    </div>
  );
}

function fields(b: Block, set: (b: Block) => void): ReactNode {
  switch (b.type) {
    case "statement":
      return (
        <TextField
          label="What you'd say out loud"
          value={b.text}
          max={140}
          rows={3}
          onChange={(text) => set({ ...b, text })}
        />
      );
    case "currently":
      return <TextField label="Currently" value={b.text} max={120} onChange={(text) => set({ ...b, text })} />;
    case "whyHere":
      return <WhyHereForm b={b} set={set} />;
    case "askMe":
      return <ChipsForm b={b} set={set} />;
    case "elsewhere":
      return <LinksForm b={b} set={set} />;
    case "media":
      return <MediaForm b={b} set={set} />;
    case "portrait":
    case "object":
      return <SingleImageForm b={b} set={set} />;
    case "work":
      return <WorkForm workId={b.workId} />;
    case "colleagueNote":
      return (
        <>
          <p className="drawer-quote">{b.text}</p>
          <p className="drawer-hint">
            Notes come from colleagues. You can move this one but not change it.
            {!b.approved && " It shows once they approve it."}
          </p>
        </>
      );
    default:
      return null;
  }
}

function TextField(props: {
  label: string;
  value: string;
  max: number;
  rows?: number;
  hint?: string;
  onChange: (v: string) => void;
}) {
  const id = useId();
  const left = props.max - props.value.length;
  return (
    <div className="ed-field">
      <label htmlFor={id}>{props.label}</label>
      {props.rows ? (
        <textarea
          id={id}
          rows={props.rows}
          value={props.value}
          maxLength={props.max}
          onChange={(e) => props.onChange(e.target.value)}
        />
      ) : (
        <input id={id} value={props.value} maxLength={props.max} onChange={(e) => props.onChange(e.target.value)} />
      )}
      <p className={`ed-count ${left < 15 ? "is-low" : ""}`} aria-live="polite">
        {props.value.trim().length === 0 ? "This can't be empty." : `${left} left`}
      </p>
      {props.hint && <p className="drawer-hint">{props.hint}</p>}
    </div>
  );
}

function WhyHereForm({ b, set }: { b: Extract<Block, { type: "whyHere" }>; set: (b: Block) => void }) {
  const id = useId();
  return (
    <>
      <div className="ed-field">
        <label htmlFor={id}>Prompt</label>
        <select
          id={id}
          value={b.promptId}
          onChange={(e) => set({ ...b, promptId: e.target.value as typeof b.promptId })}
        >
          {PROMPTS.map((p) => (
            <option key={p.id} value={p.id}>
              {p.text}
            </option>
          ))}
        </select>
      </div>
      <TextField label="Your answer" value={b.text} max={1200} rows={7} onChange={(text) => set({ ...b, text })} />
    </>
  );
}

function ChipsForm({ b, set }: { b: Extract<Block, { type: "askMe" }>; set: (b: Block) => void }) {
  const [draft, setDraft] = useState("");
  const id = useId();
  const add = () => {
    const v = draft.trim().slice(0, 40);
    if (!v || b.chips.length >= 6) return;
    set({ ...b, chips: [...b.chips, v] });
    setDraft("");
  };
  return (
    <div className="ed-field">
      <p className="ed-label">Three to six things people can ask you about</p>
      <ul className="flex flex-wrap gap-2">
        {b.chips.map((c, i) => (
          <li key={`${c}-${i}`} className="ed-chip">
            {c}
            <button
              type="button"
              aria-label={`Remove ${c}`}
              disabled={b.chips.length <= 3}
              onClick={() => set({ ...b, chips: b.chips.filter((_, j) => j !== i) })}
            >
              ×
            </button>
          </li>
        ))}
      </ul>
      {b.chips.length < 6 && (
        <div className="mt-2 flex gap-2">
          <label htmlFor={id} className="sr-only">
            Add a topic
          </label>
          <input
            id={id}
            value={draft}
            maxLength={40}
            placeholder="Add a topic"
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                add();
              }
            }}
          />
          <button type="button" className="ed-btn" onClick={add}>
            Add
          </button>
        </div>
      )}
    </div>
  );
}

function LinksForm({ b, set }: { b: Extract<Block, { type: "elsewhere" }>; set: (b: Block) => void }) {
  const update = (i: number, patch: Partial<{ label: string; url: string }>) =>
    set({ ...b, links: b.links.map((l, j) => (j === i ? { ...l, ...patch } : l)) });
  return (
    <div className="flex flex-col gap-4">
      {b.links.map((l, i) => (
        <fieldset key={i} className="ed-fieldset">
          <legend className="sr-only">Link {i + 1}</legend>
          <div className="ed-field">
            <label htmlFor={`${b.id}-l${i}`}>Label</label>
            <input
              id={`${b.id}-l${i}`}
              value={l.label}
              maxLength={40}
              onChange={(e) => update(i, { label: e.target.value })}
            />
          </div>
          <div className="ed-field">
            <label htmlFor={`${b.id}-u${i}`}>Address</label>
            <input id={`${b.id}-u${i}`} type="url" value={l.url} onChange={(e) => update(i, { url: e.target.value })} />
          </div>
          {b.links.length > 1 && (
            <button
              type="button"
              className="ed-link self-start"
              onClick={() => set({ ...b, links: b.links.filter((_, j) => j !== i) })}
            >
              Remove link
            </button>
          )}
        </fieldset>
      ))}
      {b.links.length < 6 && (
        <button
          type="button"
          className="ed-btn self-start"
          onClick={() => set({ ...b, links: [...b.links, { label: "Portfolio", url: "https://dribbble.com/" }] })}
        >
          Add a link
        </button>
      )}
      <p className="drawer-hint">
        Links must start with https and go to a site on the allowed list, like LinkedIn, Dribbble or GitHub.
      </p>
    </div>
  );
}

/* ------------------------------------------------------------------------------------------------ */

function MediaForm({ b, set }: { b: Extract<Block, { type: "media" }>; set: (b: Block) => void }) {
  const ed = useEditor();
  const items = b.mediaIds.map((id) => ed.data!.media.get(id)).filter((m): m is Media => !!m);
  const selectId = useId();
  const treatments = [
    { id: "plain", label: "Plain", ok: true },
    { id: "pile", label: "Pile you can shuffle", ok: b.mediaIds.length >= 2 },
    { id: "lens", label: "Lens: before and after", ok: b.mediaIds.length === 2 },
  ] as const;
  return (
    <>
      <div className="ed-field">
        <label htmlFor={selectId}>How it moves</label>
        <select
          id={selectId}
          value={b.treatment.id}
          onChange={(e) => set({ ...b, treatment: { id: e.target.value as "plain", props: {} } })}
        >
          {treatments.map((t) => (
            <option key={t.id} value={t.id} disabled={!t.ok}>
              {t.label}
              {!t.ok ? (t.id === "lens" ? " (needs two images)" : " (needs two or more)") : ""}
            </option>
          ))}
        </select>
      </div>
      <TextField
        label="Caption (optional)"
        value={b.caption ?? ""}
        max={280}
        onChange={(v) => set({ ...b, caption: v.trim() ? v : undefined })}
      />
      <div className="flex flex-col gap-4">
        {items.map((m) => (
          <ImageMeta
            key={m.id}
            m={m}
            onRemove={
              b.mediaIds.length > 1
                ? () => {
                    const mediaIds = b.mediaIds.filter((x) => x !== m.id);
                    const t = b.treatment.id;
                    const fits =
                      (t === "pile" && mediaIds.length >= 2) ||
                      (t === "lens" && mediaIds.length === 2) ||
                      t === "plain";
                    set({ ...b, mediaIds, treatment: fits ? b.treatment : { id: "plain", props: {} } });
                  }
                : undefined
            }
          />
        ))}
      </div>
      <FileButton label="Add images" multiple onFiles={(f) => ed.addImages(f, b.id)} />
    </>
  );
}

function ImageMeta({ m, onRemove }: { m: Media; onRemove?: () => void }) {
  const ed = useEditor();
  const id = useId();
  const missing = !m.alt && !m.decorative;
  return (
    <div className={`ed-image ${missing ? "is-missing" : ""}`}>
      <FocalPicker m={m} />
      <div className="flex min-w-0 flex-1 flex-col gap-2">
        <label htmlFor={id} className="ed-label">
          Describe it for someone who can't see it
        </label>
        <textarea
          id={id}
          rows={2}
          maxLength={400}
          value={m.alt ?? ""}
          disabled={m.decorative}
          placeholder={
            m.decorative ? "Marked decorative" : "A whiteboard covered in sticky notes after a service safari"
          }
          onChange={(e) => ed.updateMedia({ ...m, alt: e.target.value.trim() ? e.target.value : undefined })}
        />
        <label className="ed-check">
          <input
            type="checkbox"
            checked={!!m.decorative}
            onChange={(e) => ed.updateMedia({ ...m, decorative: e.target.checked || undefined })}
          />
          It's decorative, there's nothing to describe
        </label>
        <UploadState id={m.id} />
        {onRemove && (
          <button type="button" className="ed-link self-start" onClick={onRemove}>
            Take out of this block
          </button>
        )}
      </div>
    </div>
  );
}

/** How an upload is going, with a way to try again. The image on the panel shows the same thing. */
function UploadState({ id }: { id: string }) {
  const ed = useEditor();
  const u = ed.uploads[id];
  if (!u) return null;
  if (u.failed)
    return (
      <div className="drawer-error flex flex-col items-start gap-2" role="alert">
        <span>The upload stopped. {u.failed}</span>
        <button type="button" className="ed-btn" onClick={() => ed.retryUpload(id)}>
          Try again
        </button>
      </div>
    );
  return (
    <p className="drawer-hint" role="status">
      Uploading, {Math.round(u.progress * 100)}%. You can keep working.
    </p>
  );
}

/**
 * Click the thumbnail to say where the image should stay in view when a treatment crops it.
 * Arrow keys move the point for keyboard users.
 */
function FocalPicker({ m }: { m: Media }) {
  const ed = useEditor();
  const f = m.focal ?? { x: 0.5, y: 0.5 };
  const set = (x: number, y: number) =>
    ed.updateMedia({ ...m, focal: { x: Math.round(clamp01(x) * 100) / 100, y: Math.round(clamp01(y) * 100) / 100 } });
  return (
    <button
      type="button"
      className="ed-thumb ed-focal"
      style={focalBox(m)}
      aria-label={`Focal point, ${Math.round(f.x * 100)}% across and ${Math.round(f.y * 100)}% down. Click the image or use the arrow keys to move it.`}
      onClick={(e) => {
        const r = e.currentTarget.getBoundingClientRect();
        // Keyboard "clicks" have no position; keep the point where it is.
        if (e.detail === 0) return;
        set((e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height);
      }}
      onKeyDown={(e) => {
        const d = { ArrowLeft: [-0.05, 0], ArrowRight: [0.05, 0], ArrowUp: [0, -0.05], ArrowDown: [0, 0.05] }[e.key];
        if (!d) return;
        e.preventDefault();
        set(f.x + d[0], f.y + d[1]);
      }}
    >
      <Artwork
        media={m}
        swatch={swatchFor(m, THUMB)}
        className="pointer-events-none h-full w-full"
        showUpload={false}
      />
      <span className="ed-focal-dot" style={{ left: `${f.x * 100}%`, top: `${f.y * 100}%` }} aria-hidden />
    </button>
  );
}

/** The picker takes the image's own shape, so the dot lands where it means. */
function focalBox(m: Media) {
  const r = m.renditions[0];
  const ratio = r?.width && r?.height ? r.width / r.height : 1;
  return ratio >= 1
    ? { width: 96, height: Math.round(96 / ratio), flexBasis: 96 }
    : { width: Math.round(96 * ratio), height: 96, flexBasis: Math.round(96 * ratio) };
}

const clamp01 = (n: number) => Math.max(0, Math.min(1, n));

function SingleImageForm({ b, set }: { b: Extract<Block, { type: "portrait" | "object" }>; set: (b: Block) => void }) {
  const ed = useEditor();
  const m = ed.data!.media.get(b.mediaId);
  return (
    <>
      {m && (
        <div className="ed-thumb is-large">
          <Artwork media={m} swatch={swatchFor(m, THUMB)} className="h-full w-full" showUpload={false} />
        </div>
      )}
      <TextField
        label="Describe it for someone who can't see it"
        value={b.alt}
        max={400}
        rows={2}
        onChange={(alt) => set({ ...b, alt })}
      />
      <FileButton label="Replace the photo" onFiles={(f) => f[0] && ed.replaceImage(b.id, f[0])} />
    </>
  );
}

export function FileButton({
  label,
  multiple,
  onFiles,
  className = "ed-btn self-start",
}: {
  label: string;
  multiple?: boolean;
  onFiles: (files: File[]) => void;
  className?: string;
}) {
  const ref = useRef<HTMLInputElement>(null);
  return (
    <>
      <button type="button" className={className} onClick={() => ref.current?.click()}>
        {label}
      </button>
      <input
        ref={ref}
        type="file"
        accept="image/jpeg,image/png,image/webp,image/gif,image/avif"
        multiple={multiple}
        hidden
        aria-label={label}
        onChange={(e) => {
          const files = Array.from(e.target.files ?? []);
          e.target.value = "";
          if (files.length) onFiles(files);
        }}
      />
    </>
  );
}

/* ------------------------------------------------------------------------------------------------ */

type WorkDraft = Omit<Work, "year" | "confidentiality"> & { year: string; confidentiality?: Work["confidentiality"] };

export function WorkForm({
  workId,
  embedded,
  onSaved,
}: {
  workId?: string;
  /** Inside the first-time guide: no back link or heading of its own. */
  embedded?: boolean;
  onSaved?: () => void;
}) {
  const ed = useEditor();
  const existing = workId ? ed.data!.works.find((w) => w.id === workId) : undefined;
  const ownerId = ed.data!.person.id;
  const [w, setW] = useState<WorkDraft>(() =>
    existing
      ? { ...existing, year: String(existing.year) }
      : {
          id: uid(`w-${ownerId}`),
          ownerId,
          title: "",
          year: String(new Date().getFullYear()),
          role: "",
          outcome: "",
          whyProud: "",
          mediaIds: [],
          collaborators: [],
        },
  );
  const [error, setError] = useState<string>();
  const [saved, setSaved] = useState(false);
  const patch = (p: Partial<WorkDraft>) => {
    setW((x) => ({ ...x, ...p }));
    setSaved(false);
  };
  const conf = useId();

  const save = async () => {
    const year = Number(w.year);
    const missing = (["title", "role", "outcome", "whyProud"] as const).filter((k) => !w[k].trim());
    if (missing.length) return setError("Fill in the title, your role, what changed and why you're proud of it.");
    if (!Number.isInteger(year) || year < 2001 || year > new Date().getFullYear() + 1)
      return setError("Add the year it shipped.");
    if (!w.confidentiality) return setError("Choose who can see this project. There's no default on purpose.");
    if (w.confidentiality === "anonymized" && !w.clientLabel?.trim())
      return setError('Anonymized work needs a client label, like "A national retailer".');
    setError(undefined);
    const work: Work = {
      ...w,
      year,
      confidentiality: w.confidentiality,
      clientLabel: w.confidentiality === "anonymized" ? w.clientLabel : undefined,
    };
    const id = await ed.saveWork(work, !existing);
    if (id) {
      setSaved(true);
      onSaved?.();
    }
  };

  const images = w.mediaIds.map((id) => ed.data!.media.get(id)).filter((m): m is Media => !!m);
  return (
    <div className="flex flex-col gap-4">
      {!workId && !embedded && (
        <>
          <button type="button" className="ed-link self-start" onClick={() => ed.select(null)}>
            ← All blocks
          </button>
          <h2 className="ed-h">A project you're proud of</h2>
        </>
      )}
      <TextField label="Title" value={w.title} max={120} onChange={(title) => patch({ title })} />
      <div className="ed-field">
        <label htmlFor={`${w.id}-year`}>Year</label>
        <input
          id={`${w.id}-year`}
          inputMode="numeric"
          value={w.year}
          maxLength={4}
          onChange={(e) => patch({ year: e.target.value.replace(/\D/g, "") })}
        />
      </div>
      <TextField label="Your role" value={w.role} max={120} onChange={(role) => patch({ role })} />
      <TextField
        label="What changed because of it"
        value={w.outcome}
        max={600}
        rows={3}
        onChange={(outcome) => patch({ outcome })}
      />
      <TextField
        label="Why you're proud of it"
        value={w.whyProud}
        max={800}
        rows={4}
        onChange={(whyProud) => patch({ whyProud })}
      />
      <fieldset className="ed-fieldset" aria-describedby={conf}>
        <legend className="ed-label">Can people outside Slalom see this?</legend>
        <p id={conf} className="drawer-hint">
          Pick one. Internal projects are only shown to people signed in at Slalom.
        </p>
        {(
          [
            ["public", "Yes, with the client's name"],
            ["anonymized", "Yes, without the client's name"],
            ["internal", "No, Slalom people only"],
          ] as const
        ).map(([v, label]) => (
          <label key={v} className="ed-check">
            <input
              type="radio"
              name={`${w.id}-conf`}
              checked={w.confidentiality === v}
              onChange={() => patch({ confidentiality: v })}
            />
            {label}
          </label>
        ))}
        {w.confidentiality === "anonymized" && (
          <div className="ed-field mt-2">
            <label htmlFor={`${w.id}-client`}>How to describe the client</label>
            <input
              id={`${w.id}-client`}
              value={w.clientLabel ?? ""}
              maxLength={80}
              placeholder="A national retailer"
              onChange={(e) => patch({ clientLabel: e.target.value })}
            />
          </div>
        )}
      </fieldset>
      <div className="flex flex-col gap-3">
        <p className="ed-label">Images</p>
        {images.map((m) => (
          <ImageMeta key={m.id} m={m} onRemove={() => patch({ mediaIds: w.mediaIds.filter((x) => x !== m.id) })} />
        ))}
        {w.mediaIds.length < 12 && (
          <FileButton
            label="Add images"
            multiple
            onFiles={async (files) => {
              const added: string[] = [];
              for (const f of files) {
                const m = await ed.uploadImage(f);
                if (m) added.push(m.id);
              }
              setW((x) => ({ ...x, mediaIds: [...x.mediaIds, ...added].slice(0, 12) }));
              setSaved(false);
            }}
          />
        )}
      </div>
      {error && (
        <p className="drawer-error" role="alert">
          {error}
        </p>
      )}
      <div className="flex items-center gap-3">
        <button type="button" className="ed-btn is-primary" onClick={save}>
          {existing ? "Save project" : "Add to my space"}
        </button>
        {saved && <span className="ed-dim">Saved</span>}
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------------------------------------ */

const STARTER_LABELS: Record<StarterId, string> = {
  editorial: "Editorial",
  gallery: "Gallery",
  scrapbook: "Scrapbook",
  quiet: "Quiet",
};

function ThemeForm() {
  const ed = useEditor();
  const t = ed.data!.space.theme;
  const pal = PALETTES[t.palette];
  const pairing = useId();
  const accentId = useId();
  const ratio = t.accent ? contrastRatio(t.accent, pal.bg) : contrastRatio(pal.accent, pal.bg);
  const failing = !!t.accent && ratio < AA_TEXT;

  const fix = () => {
    if (!t.accent) return;
    let c = t.accent;
    for (let i = 1; i <= 20 && contrastRatio(c, pal.bg) < AA_TEXT; i++) c = mix(t.accent, pal.fg, i / 20);
    ed.setTheme({ accent: c });
  };

  return (
    <div className="flex flex-col gap-6">
      <section>
        <h2 className="ed-label">Start from</h2>
        <div className="mt-2 grid grid-cols-2 gap-2">
          {(Object.keys(STARTER_THEMES) as StarterId[]).map((id) => {
            const s = STARTER_THEMES[id];
            const p = PALETTES[s.palette];
            return (
              <button
                key={id}
                type="button"
                className="ed-starter"
                style={{ background: p.bg, color: p.fg }}
                onClick={() => ed.applyStarter(id)}
              >
                <span style={{ fontFamily: TYPE_PAIRINGS[s.typePairing].display }}>{STARTER_LABELS[id]}</span>
              </button>
            );
          })}
        </div>
      </section>

      <fieldset>
        <legend className="ed-label">Palette</legend>
        <div className="mt-2 grid grid-cols-6 gap-2">
          {PALETTE_IDS.map((id: PaletteId) => {
            const p = PALETTES[id];
            return (
              <button
                key={id}
                type="button"
                className="ed-swatch"
                aria-pressed={t.palette === id}
                aria-label={p.label}
                title={p.label}
                style={{ background: p.bg, color: p.accent }}
                onClick={() => ed.setTheme({ palette: id })}
              >
                <span style={{ background: p.fg }} />
                <span style={{ background: p.accent }} />
              </button>
            );
          })}
        </div>
      </fieldset>

      <div className="ed-field">
        <label htmlFor={pairing}>Type</label>
        <select
          id={pairing}
          value={t.typePairing}
          onChange={(e) => ed.setTheme({ typePairing: e.target.value as Theme["typePairing"] })}
        >
          {TYPE_PAIRING_IDS.map((id) => (
            <option key={id} value={id}>
              {TYPE_PAIRINGS[id].label}
            </option>
          ))}
        </select>
      </div>

      <Segmented
        label="Background"
        value={t.background.mode === "photo" || t.background.mode === "shader" ? "flat" : t.background.mode}
        options={[
          ["flat", "Flat"],
          ["grain", "Grain"],
          ["gradient", "Gradient"],
        ]}
        onChange={(mode) => ed.setTheme({ background: { mode } })}
      />
      <Segmented
        label="Motion"
        value={t.motion}
        options={[
          ["still", "Still"],
          ["drift", "Drift"],
          ["magnetic", "Magnetic"],
          ["parallax", "Parallax"],
        ]}
        onChange={(motion) => ed.setTheme({ motion })}
      />
      <Segmented
        label="Cursor"
        value={t.cursor === "trail" ? "default" : t.cursor}
        options={[
          ["default", "Normal"],
          ["spotlight", "Spotlight"],
        ]}
        onChange={(cursor) => ed.setTheme({ cursor })}
      />

      <div className="ed-field">
        <label htmlFor={accentId}>Accent color</label>
        <div className="flex items-center gap-2">
          <input
            id={accentId}
            type="color"
            className="ed-color"
            value={t.accent ?? pal.accent}
            onChange={(e) => ed.setTheme({ accent: e.target.value.toUpperCase() })}
          />
          <code className="ed-dim">{t.accent ?? `${pal.accent} (palette)`}</code>
          {t.accent && (
            <button type="button" className="ed-link" onClick={() => ed.setTheme({ accent: undefined })}>
              Use the palette's
            </button>
          )}
        </div>
        <p className={failing ? "drawer-error" : "drawer-hint"} role={failing ? "alert" : undefined}>
          {failing
            ? `This accent is ${ratio.toFixed(2)}:1 on your background. It needs ${AA_TEXT}:1 to be readable, so it won't save.`
            : `${ratio.toFixed(1)}:1 on your background. Readable.`}
        </p>
        {failing && (
          <button type="button" className="ed-btn self-start" onClick={fix}>
            Fix it for me
          </button>
        )}
      </div>
    </div>
  );
}

function Segmented<T extends string>(props: {
  label: string;
  value: T;
  options: readonly (readonly [T, string])[];
  onChange: (v: T) => void;
}) {
  return (
    <fieldset>
      <legend className="ed-label">{props.label}</legend>
      <div className="ed-seg mt-2">
        {props.options.map(([v, label]) => (
          <button key={v} type="button" aria-pressed={props.value === v} onClick={() => props.onChange(v)}>
            {label}
          </button>
        ))}
      </div>
    </fieldset>
  );
}
