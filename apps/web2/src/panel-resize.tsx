import { useRef } from "react";
import type { KeyboardEvent, PointerEvent } from "react";

export function PanelResize({ side, label, panelId, width, min, max, onResize }: {
  side: "left" | "right";
  label: string;
  panelId: string;
  width: number;
  min: number;
  max: number;
  onResize: (width: number) => void;
}) {
  const start = useRef<{ x: number; width: number }>(null);
  const direction = side === "left" ? 1 : -1;
  const resize = (next: number) => onResize(Math.round(Math.min(max, Math.max(min, next))));
  const onPointerDown = (event: PointerEvent<HTMLDivElement>) => {
    if (event.button !== 0) return;
    const panel = document.getElementById(panelId);
    if (!panel) return;
    start.current = { x: event.clientX, width: panel.getBoundingClientRect().width };
    event.currentTarget.setPointerCapture(event.pointerId);
  };
  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const panelWidth = document.getElementById(panelId)?.getBoundingClientRect().width ?? width;
    let next: number;
    switch (event.key) {
      case "ArrowLeft": next = panelWidth - 16 * direction; break;
      case "ArrowRight": next = panelWidth + 16 * direction; break;
      case "Home": next = min; break;
      case "End": next = max; break;
      default: return;
    }
    event.preventDefault();
    resize(next);
  };
  return <div className={`panel-resize panel-resize-${side}`} role="separator" tabIndex={0}
    aria-orientation="vertical" aria-label={label} aria-controls={panelId}
    aria-valuemin={min} aria-valuemax={max} aria-valuenow={width}
    onKeyDown={onKeyDown} onPointerDown={onPointerDown}
    onPointerMove={event => {
      if (start.current) resize(start.current.width + direction * (event.clientX - start.current.x));
    }}
    onLostPointerCapture={() => { start.current = null; }} />;
}
