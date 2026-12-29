import React, { useRef, useEffect } from "react";
import { GripVertical } from "lucide-react";
export default function Grip({ label, selector, drop, tap }) {
  const drag = useRef(),
    moved = useRef(false);
  function finish() {
    const d = drag.current;
    if (!d) return;
    cancelAnimationFrame(d.frame);
    d.target?.classList.remove("dropHere");
    d.source?.classList.remove("dragging");
    drag.current = null;
  }
  useEffect(() => finish, []);
  function track(d) {
    d.target?.classList.remove("dropHere");
    d.target = document.elementFromPoint(d.x, d.y)?.closest(selector);
    d.target?.classList.add("dropHere");
  }
  function scroll() {
    const d = drag.current;
    if (!d) return;
    const lanes = d.source?.closest(".lanes");
    if (lanes) {
      const rect = lanes.getBoundingClientRect();
      if (d.x < rect.left + 48 || d.x > rect.right - 48) {
        lanes.scrollBy(d.x < rect.left + 48 ? -10 : 10, 0);
        track(d);
      }
    }
    if (d.y < 80 || d.y > innerHeight - 120) {
      window.scrollBy(0, d.y < 80 ? -12 : 12);
      track(d);
    }
    d.frame = requestAnimationFrame(scroll);
  }
  return (
    <button
      type="button"
      className="grip"
      aria-label={label}
      onPointerDown={(e) => {
        if (!e.isPrimary || e.button !== 0) return;
        moved.current = false;
        drag.current = {
          x: e.clientX,
          y: e.clientY,
          source: e.currentTarget.closest(selector),
        };
        e.currentTarget.setPointerCapture(e.pointerId);
      }}
      onPointerMove={(e) => {
        const d = drag.current;
        if (!d) return;
        if (!moved.current) {
          if (Math.hypot(d.x - e.clientX, d.y - e.clientY) < 5) return;
          moved.current = true;
          d.source?.classList.add("dragging");
          d.frame = requestAnimationFrame(scroll);
        }
        d.x = e.clientX;
        d.y = e.clientY;
        track(d);
      }}
      onPointerUp={(e) => {
        const target = document
          .elementFromPoint(e.clientX, e.clientY)
          ?.closest(selector);
        finish();
        if (moved.current && target) drop(target);
      }}
      onPointerCancel={finish}
      onLostPointerCapture={finish}
      onClick={(e) => {
        if (!moved.current || !e.detail) tap?.();
      }}
    >
      <GripVertical size={17} />
    </button>
  );
}
