import { PROMPTS } from "@/content/prompts";
import { useFloorNav } from "@/components/floor/context";

export function WhyHere({ promptId, text }: { promptId: string; text: string }) {
  const prompt = PROMPTS.find((p) => p.id === promptId);
  const long = text.length > 220;
  return (
    <blockquote className="flex h-full flex-col gap-3">
      {prompt && promptId !== "own" && (
        <p className="font-accent text-[clamp(13px,1cqw,16px)] italic opacity-80">{prompt.text}</p>
      )}
      <p
        className={
          long ? "text-[clamp(15px,1.25cqw,21px)] leading-snug" : "text-[clamp(17px,1.7cqw,30px)] leading-tight"
        }
        style={{ fontFamily: "var(--space-font-body)" }}
      >
        {text}
      </p>
    </blockquote>
  );
}

export function ColleagueNote({ from, text }: { from: string; text: string }) {
  const nav = useFloorNav();
  return (
    <figure className="note-card flex h-full flex-col justify-between gap-3 rounded-[6px] p-4">
      <blockquote className="font-accent text-[clamp(15px,1.25cqw,21px)] leading-snug italic">{text}</blockquote>
      <figcaption className="space-meta">
        From{" "}
        {nav.canReach(from) ? (
          <button
            type="button"
            className="space-link font-medium"
            onClick={() => nav.goToPerson(from)}
            data-interactive
          >
            {nav.nameOf(from)}
          </button>
        ) : (
          (nav.nameOf(from) ?? "a colleague")
        )}
      </figcaption>
    </figure>
  );
}

export function AskMe({ chips }: { chips: string[] }) {
  return (
    <div className="flex h-full flex-col gap-3">
      <p className="space-meta">Ask me about</p>
      <ul className="flex flex-wrap gap-2">
        {chips.map((c, i) => (
          <li
            key={c}
            className="ask-chip space-chip text-[clamp(13px,1cqw,16px)]"
            style={{ animationDelay: `${i * -0.7}s` }}
          >
            {c}
          </li>
        ))}
      </ul>
    </div>
  );
}

export function Currently({ text }: { text: string }) {
  return (
    <p className="flex items-baseline gap-2 text-[clamp(13px,1cqw,16px)]">
      <span aria-hidden className="pulse-dot inline-block h-2 w-2 shrink-0 rounded-full" />
      <span className="space-meta shrink-0">Currently</span>
      <span>{text}</span>
    </p>
  );
}

export function Elsewhere({ links }: { links: { label: string; url: string }[] }) {
  return (
    <ul className="flex flex-wrap gap-2">
      {links.map((l) => (
        <li key={l.url}>
          <a
            href={l.url}
            target="_blank"
            rel="noopener noreferrer"
            className="space-chip inline-block text-[13px] font-medium"
          >
            {l.label} ↗
          </a>
        </li>
      ))}
    </ul>
  );
}
