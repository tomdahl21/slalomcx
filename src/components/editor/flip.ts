import { useLayoutEffect, useRef } from "react";
import { useMotion } from "@/lib/motion";

/**
 * When blocks change places, each one glides from where it was to where it is now. FLIP: measure
 * after the change, then animate a transform back to zero. Transforms only, never layout, and
 * nothing at all with reduced motion.
 */
export function useBlockFlip(active: boolean, order: string) {
  const { enabled } = useMotion();
  const last = useRef(new Map<string, DOMRect>());
  useLayoutEffect(() => {
    if (!active) return;
    const els = [...document.querySelectorAll<HTMLElement>(".panel.is-editing .block-shell[data-id]")];
    const next = new Map(els.map((el) => [el.dataset.id!, el.getBoundingClientRect()]));
    if (enabled) {
      for (const el of els) {
        const before = last.current.get(el.dataset.id!);
        const now = next.get(el.dataset.id!)!;
        if (!before || el.classList.contains("is-dragging")) continue;
        const dx = before.left - now.left;
        const dy = before.top - now.top;
        if (Math.abs(dx) < 1 && Math.abs(dy) < 1) continue;
        el.animate([{ transform: `translate3d(${dx}px, ${dy}px, 0)` }, { transform: "translate3d(0, 0, 0)" }], {
          duration: 320,
          easing: "cubic-bezier(0.2, 0.8, 0.2, 1)",
        });
      }
    }
    last.current = next;
  }, [active, enabled, order]);
}
