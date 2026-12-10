import type { ReactNode } from "react";
import { capabilityLabel } from "@/content/capabilities";
import { useMotion } from "@/lib/motion";
import type { PanelData } from "@/components/floor/data";
import { SlalomLogo } from "./SlalomLogo";

/**
 * Layers 1 and 2: ours, quiet, the same on every panel. It sits in the corners outside the panel so
 * a space can never cover it, and its color follows the room so it never needs to match a theme.
 * No entrance animation: it's the one thing that stays put.
 */
export function Frame(props: {
  current?: PanelData;
  index: number;
  total: number;
  dark: boolean;
  idle: boolean;
  nextName?: string;
  prevName?: string;
  onPrev: () => void;
  onNext: () => void;
  onHome: () => void;
  onMap: () => void;
  /** Extra controls at the start of the top right corner, like "Edit my space". */
  extra?: ReactNode;
  /** While editing, these replace the top right corner and the bottom corners step aside. */
  controls?: ReactNode;
  bottom?: ReactNode;
  /** The Floor is held still while a panel is being edited, so the arrows do nothing. */
  locked?: boolean;
}) {
  const { current, index, total, dark, idle } = props;
  const { userPaused, setUserPaused, reduced } = useMotion();
  const p = current?.person;
  const years =
    p?.startYear === undefined
      ? undefined
      : p.status === "alumni"
        ? `Slalom, ${p.startYear} to ${p.endYear}`
        : `Since ${p.startYear}`;

  return (
    <div className={`frame ${dark ? "is-dark" : ""}`}>
      <div className="corner tl">
        <button
          type="button"
          className="frame-btn -m-2 p-2"
          onClick={props.onHome}
          aria-label="Slalom. Back to the start"
        >
          <SlalomLogo height={14} color={dark ? "white" : "black"} />
        </button>
      </div>

      <div className="corner tr">
        {props.controls ?? (
          <>
            {props.extra}
            {index > 0 && (
              <p className="frame-question hidden md:block">Why is customer experience design special at Slalom?</p>
            )}
            <button type="button" className="frame-btn frame-pill" onClick={props.onMap} aria-keyshortcuts="M">
              Everyone <span className="frame-dim">({total})</span>
            </button>
            {!reduced && (
              <button
                type="button"
                className="frame-btn frame-pill"
                aria-pressed={userPaused}
                onClick={() => setUserPaused(!userPaused)}
              >
                {userPaused ? "Play motion" : "Pause motion"}
              </button>
            )}
          </>
        )}
      </div>

      {props.bottom ? (
        <div className="corner bl is-wide">{props.bottom}</div>
      ) : (
        <>
          <div className="corner bl">
            {p ? (
              <div key={p.id} className="frame-person">
                <p className="frame-name">
                  {p.displayName}
                  {p.status === "alumni" && <span className="frame-tag">Alumni</span>}
                </p>
                <p className="frame-meta">{[p.role, p.office, years].filter(Boolean).join(" · ")}</p>
                <p className="frame-meta frame-dim hidden sm:block">
                  {p.capabilities.map(capabilityLabel).join(" · ")}
                </p>
              </div>
            ) : (
              <p className="frame-meta">Customer experience at Slalom</p>
            )}
          </div>

          <div className="corner br">
            <span className="frame-meta tabular-nums" aria-hidden>
              {String(index).padStart(2, "0")} / {String(total).padStart(2, "0")}
            </span>
            <button
              type="button"
              className="frame-btn frame-arrow"
              onClick={props.onPrev}
              disabled={index === 0 || props.locked}
              aria-label={props.prevName ? `Previous: ${props.prevName}` : "Previous"}
              data-tip={props.prevName}
            >
              ←
            </button>
            <button
              type="button"
              className={`frame-btn frame-arrow ${idle && index < total ? "is-nudging" : ""}`}
              onClick={props.onNext}
              disabled={index >= total || props.locked}
              aria-label={props.nextName ? `Next: ${props.nextName}` : "Next"}
              data-tip={props.nextName}
            >
              →
            </button>
          </div>
        </>
      )}
    </div>
  );
}
