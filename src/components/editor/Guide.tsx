import { useId, useState } from "react";
import type { Block } from "@/lib/schema";
import { PROMPTS, type PromptId } from "@/content/prompts";
import { PALETTES, TYPE_PAIRINGS } from "@/lib/theme/palettes";
import { STARTER_THEMES, type StarterId } from "@/lib/theme/starters";
import { Artwork } from "@/components/media/Artwork";
import { swatchFor } from "@/components/media/palette";
import { useEditor } from "./EditorContext";
import { FileButton, WorkForm } from "./Inspector";

/**
 * The first-time path from EXPERIENCE.md, aimed at ten minutes: you, a starter, two prompts,
 * one project, then preview and send. It writes into the same draft as the editor, so the panel
 * beside it fills in as you go, and you can leave for the full editor at any step.
 */
const STEPS = ["You", "Pick a starter", "Say it", "One project", "Look and send"] as const;

/** Fixed ids, so going back to a step edits the same blocks instead of adding more. */
const IDS = { statement: "guide-statement", why1: "guide-why-1", why2: "guide-why-2", portrait: "guide-portrait" };

export function Guide() {
  const ed = useEditor();
  const step = ed.guide ?? 0;
  if (!ed.data) return null;
  const go = (n: number) => ed.setGuide(Math.max(0, Math.min(STEPS.length - 1, n)));

  return (
    <aside className="drawer" aria-label="Make your space">
      <div className="guide-head">
        <ol className="guide-steps" aria-label="Steps">
          {STEPS.map((label, i) => (
            <li key={label} aria-current={i === step ? "step" : undefined} className={i < step ? "is-done" : ""}>
              <button type="button" onClick={() => go(i)} aria-label={`Step ${i + 1}: ${label}`} />
            </li>
          ))}
        </ol>
        <p className="ed-dim">
          Step {step + 1} of {STEPS.length}
        </p>
        <h2 className="ed-h">{STEPS[step]}</h2>
      </div>
      <div className="drawer-body">
        {ed.notice && (
          <p className="drawer-error" role="alert">
            {ed.notice}
          </p>
        )}
        {step === 0 && <You onNext={() => go(1)} />}
        {step === 1 && <Starter />}
        {step === 2 && <SayIt />}
        {step === 3 && (
          <>
            <p className="drawer-hint mb-4">
              The thing you'd show first. You can add more later, and you choose who can see each one.
            </p>
            <WorkForm workId={ed.data.works[0]?.id} embedded onSaved={() => go(4)} />
          </>
        )}
        {step === 4 && <Send />}
      </div>
      <div className="guide-foot">
        <button type="button" className="ed-link" onClick={() => ed.setGuide(null)}>
          Leave the guide
        </button>
        <div className="flex gap-2">
          {step > 0 && (
            <button type="button" className="ed-btn" onClick={() => go(step - 1)}>
              Back
            </button>
          )}
          {step > 0 && step < STEPS.length - 1 && (
            <button type="button" className="ed-btn is-primary" onClick={() => go(step + 1)}>
              {step === 3 && !ed.data.works.length ? "Skip for now" : "Next"}
            </button>
          )}
        </div>
      </div>
    </aside>
  );
}

function You({ onNext }: { onNext: () => void }) {
  const ed = useEditor();
  const p = ed.data!.person;
  const [f, setF] = useState({
    displayName: p.displayName,
    role: p.role,
    office: p.office ?? "",
    startYear: String(p.startYear ?? new Date().getFullYear()),
    show: { photo: p.visibility.photo, office: p.visibility.office, years: p.visibility.years },
  });
  const [error, setError] = useState<string>();
  const portrait = ed.data!.space.blocks.find((b) => b.id === IDS.portrait) as
    Extract<Block, { type: "portrait" }> | undefined;
  const photo = portrait ? ed.data!.media.get(portrait.mediaId) : undefined;
  const altId = useId();

  const next = async () => {
    const year = Number(f.startYear);
    if (!f.displayName.trim() || !f.role.trim() || !f.office.trim())
      return setError("Add your name, title and office.");
    if (!Number.isInteger(year) || year < 2001 || year > new Date().getFullYear()) {
      return setError("Add the year you started at Slalom.");
    }
    setError(undefined);
    const ok = await ed.savePerson({
      displayName: f.displayName.trim(),
      role: f.role.trim(),
      office: f.office.trim(),
      startYear: year,
      visibility: f.show,
      photoMediaId: photo?.id,
    });
    if (ok) onNext();
  };

  return (
    <div className="flex flex-col gap-4">
      <Field label="Name" value={f.displayName} max={120} onChange={(displayName) => setF({ ...f, displayName })} />
      <Field label="Title" value={f.role} max={160} onChange={(role) => setF({ ...f, role })} />
      <Field label="Office" value={f.office} max={80} onChange={(office) => setF({ ...f, office })} />
      <Field
        label="Year you started at Slalom"
        value={f.startYear}
        max={4}
        numeric
        onChange={(startYear) => setF({ ...f, startYear: startYear.replace(/\D/g, "") })}
      />

      <div className="flex flex-col gap-2">
        <p className="ed-label">A photo of you</p>
        {photo && (
          <div className="ed-thumb is-large">
            <Artwork
              media={photo}
              swatch={swatchFor(photo, PALETTES[ed.data!.space.theme.palette])}
              className="h-full w-full"
            />
          </div>
        )}
        <FileButton
          label={photo ? "Use a different photo" : "Add a photo"}
          onFiles={async (files) => {
            const m = await ed.uploadImage(files[0]);
            if (!m) return;
            const first = f.displayName.trim().split(" ")[0] || "me";
            ed.upsertBlock({
              id: IDS.portrait,
              type: "portrait",
              mediaId: m.id,
              alt: portrait?.alt ?? `Photo of ${first}`,
            });
          }}
        />
        {portrait && (
          <div className="ed-field">
            <label htmlFor={altId}>Describe it for someone who can't see it</label>
            <input
              id={altId}
              value={portrait.alt}
              maxLength={400}
              onChange={(e) => ed.upsertBlock({ ...portrait, alt: e.target.value })}
            />
          </div>
        )}
      </div>

      <fieldset className="ed-fieldset">
        <legend className="ed-label">Choose what to show</legend>
        <p className="drawer-hint">Hidden details stay with you and the curators.</p>
        {(
          [
            ["photo", "My photo"],
            ["office", "My office"],
            ["years", "When I started"],
          ] as const
        ).map(([k, label]) => (
          <label key={k} className="ed-check">
            <input
              type="checkbox"
              checked={f.show[k]}
              onChange={(e) => setF({ ...f, show: { ...f.show, [k]: e.target.checked } })}
            />
            {label}
          </label>
        ))}
      </fieldset>

      {error && (
        <p className="drawer-error" role="alert">
          {error}
        </p>
      )}
      <button type="button" className="ed-btn is-primary self-start" onClick={next}>
        Next
      </button>
    </div>
  );
}

const STARTER_NOTES: Record<StarterId, string> = {
  editorial: "Big type on paper. Good if you write well.",
  gallery: "Dark and still. Lets images do the work.",
  scrapbook: "Warm and a little loose. Things you can push around.",
  quiet: "White, serif, nothing moving. Calm.",
};

function Starter() {
  const ed = useEditor();
  const current = ed.data!.space.theme;
  return (
    <div className="flex flex-col gap-3">
      <p className="drawer-hint">You can change every part of it later in the Theme tab.</p>
      {(Object.keys(STARTER_THEMES) as StarterId[]).map((id) => {
        const t = STARTER_THEMES[id];
        const p = PALETTES[t.palette];
        const on = current.palette === t.palette && current.typePairing === t.typePairing;
        return (
          <button
            key={id}
            type="button"
            aria-pressed={on}
            className="guide-starter"
            style={{ background: p.bg, color: p.fg }}
            onClick={() => ed.applyStarter(id)}
          >
            <span className="guide-starter-name" style={{ fontFamily: TYPE_PAIRINGS[t.typePairing].display }}>
              {id.charAt(0).toUpperCase() + id.slice(1)}
            </span>
            <span className="guide-starter-note" style={{ fontFamily: TYPE_PAIRINGS[t.typePairing].body }}>
              {STARTER_NOTES[id]}
            </span>
          </button>
        );
      })}
    </div>
  );
}

function SayIt() {
  const ed = useEditor();
  const blocks = ed.data!.space.blocks;
  const find = <T extends Block["type"]>(id: string, type: T) =>
    blocks.find((b) => b.id === id && b.type === type) as Extract<Block, { type: T }> | undefined;
  const statement = find(IDS.statement, "statement");

  const setStatement = (text: string) => {
    if (text.trim()) ed.upsertBlock({ id: IDS.statement, type: "statement", text });
    else if (statement) ed.removeBlock(IDS.statement);
  };

  return (
    <div className="flex flex-col gap-6">
      <Field
        label="One line you'd say out loud"
        hint="The biggest words on your panel. Plain beats clever."
        value={statement?.text ?? ""}
        max={140}
        rows={2}
        onChange={setStatement}
      />
      <Prompt id={IDS.why1} fallback="a-day" other={find(IDS.why2, "whyHere")?.promptId} />
      <Prompt id={IDS.why2} fallback="hard-here" other={find(IDS.why1, "whyHere")?.promptId} />
    </div>
  );
}

function Prompt({ id, fallback, other }: { id: string; fallback: PromptId; other?: PromptId }) {
  const ed = useEditor();
  const b = ed.data!.space.blocks.find((x) => x.id === id && x.type === "whyHere") as
    Extract<Block, { type: "whyHere" }> | undefined;
  const [promptId, setPromptId] = useState<PromptId>(b?.promptId ?? fallback);
  const [text, setText] = useState(b?.text ?? "");
  const selectId = useId();
  const textId = useId();
  const write = (pid: PromptId, t: string) => {
    if (t.trim()) ed.upsertBlock({ id, type: "whyHere", promptId: pid, text: t, answerThemeIds: [] });
    else if (b) ed.removeBlock(id);
  };
  const prompt = PROMPTS.find((p) => p.id === promptId)!;
  return (
    <div className="ed-field">
      <label htmlFor={selectId}>A question</label>
      <select
        id={selectId}
        value={promptId}
        onChange={(e) => {
          const pid = e.target.value as PromptId;
          setPromptId(pid);
          write(pid, text);
        }}
      >
        {PROMPTS.filter((p) => p.id !== other).map((p) => (
          <option key={p.id} value={p.id}>
            {p.text}
          </option>
        ))}
      </select>
      <label htmlFor={textId} className="sr-only">
        Your answer to: {prompt.text}
      </label>
      <textarea
        id={textId}
        className="mt-2"
        rows={5}
        maxLength={1200}
        value={text}
        placeholder="Say it like you'd tell a friend."
        onChange={(e) => {
          setText(e.target.value);
          write(promptId, e.target.value);
        }}
      />
    </div>
  );
}

function Send() {
  const ed = useEditor();
  const sent = ed.data!.space.state === "in_review";
  const count = ed.data!.space.blocks.length;
  return (
    <div className="flex flex-col gap-4">
      {sent ? (
        <p className="drawer-banner">Sent. A curator will look at it. You can keep editing.</p>
      ) : (
        <p className="drawer-hint">
          Look at it the way a visitor will. When it feels like you, send it. A curator checks every panel before it
          goes up, and you can keep editing while they do.
        </p>
      )}
      {count === 0 && <p className="drawer-error">Nothing here yet. Go back and say one thing at least.</p>}
      {ed.issues.length > 0 && (
        <div className="drawer-error" role="alert">
          <p className="font-semibold">Before it can go out:</p>
          <ul className="mt-2 list-disc pl-4">
            {ed.issues.map((i, n) => (
              <li key={n}>{i.message}</li>
            ))}
          </ul>
        </div>
      )}
      <div className="flex flex-wrap gap-2">
        <button type="button" className="ed-btn" onClick={() => ed.setMode("preview")}>
          See it as a visitor
        </button>
        {!sent && (
          <button type="button" className="ed-btn is-primary" disabled={count === 0} onClick={() => ed.submit()}>
            Send for review
          </button>
        )}
      </div>
      <button type="button" className="ed-link self-start" onClick={() => ed.setGuide(null)}>
        Keep editing with every option
      </button>
    </div>
  );
}

function Field(props: {
  label: string;
  value: string;
  max: number;
  rows?: number;
  hint?: string;
  numeric?: boolean;
  onChange: (v: string) => void;
}) {
  const id = useId();
  return (
    <div className="ed-field">
      <label htmlFor={id}>{props.label}</label>
      {props.hint && <p className="drawer-hint mb-2">{props.hint}</p>}
      {props.rows ? (
        <textarea
          id={id}
          rows={props.rows}
          value={props.value}
          maxLength={props.max}
          onChange={(e) => props.onChange(e.target.value)}
        />
      ) : (
        <input
          id={id}
          value={props.value}
          maxLength={props.max}
          inputMode={props.numeric ? "numeric" : undefined}
          onChange={(e) => props.onChange(e.target.value)}
        />
      )}
    </div>
  );
}
