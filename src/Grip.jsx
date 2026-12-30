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
    d.ghost?.remove();
    for (const row of d.rows || []) {
      row.style.removeProperty("translate");
      row.classList.remove("shiftRow");
    }
    drag.current = null;
  }
  useEffect(() => finish, []);
  function track(d) {
    d.target?.classList.remove("dropHere");
    d.target = document.elementFromPoint(d.x, d.y)?.closest(selector);
    if (d.ghost) {
      d.ghost.style.transform =
        "translate3d(" +
        (d.x - d.offsetX) +
        "px," +
        (d.y - d.offsetY) +
        "px,0)";
      // Measure unshifted rows so moving one out of the way doesn't undo the swap.
      let index = d.from;
      const box = d.source.parentElement.getBoundingClientRect();
      if (
        d.x >= box.left &&
        d.x <= box.right &&
        d.y >= box.top &&
        d.y <= box.bottom
      ) {
        const y = d.y - box.top;
        index = d.bounds.findIndex((b) => y < b.end);
        if (index < 0) index = d.rows.length - 1;
        d.target = d.rows[index];
      }
      d.rows.forEach((r, i) => {
        const shift =
          i > d.from && i <= index ? -1 : i < d.from && i >= index ? 1 : 0;
        r.style.translate = "0 " + shift * d.height + "px";
      });
      if (d.rows.includes(d.target)) return;
    }
    if (d.target !== d.source) d.target?.classList.add("dropHere");
  }
  function lift(d) {
    if (!d.source?.hasAttribute("data-row")) return;
    const source = d.source,
      parent = source.parentElement;
    d.rows = Array.from(parent.children).filter((el) =>
      el.hasAttribute("data-row"),
    );
    d.from = d.rows.indexOf(source);
    const rect = source.getBoundingClientRect(),
      top = parent.getBoundingClientRect().top;
    d.bounds = d.rows.map((row) => ({
      end: row.getBoundingClientRect().bottom - top,
    }));
    d.height = rect.height;
    d.offsetX = d.x - rect.left;
    d.offsetY = d.y - rect.top;
    d.ghost = source.cloneNode(true);
    d.ghost.removeAttribute("data-row");
    d.ghost.inert = true;
    d.ghost.classList.add("floatingTask");
    d.ghost.style.width = rect.width + "px";
    source.closest(".app").append(d.ghost);
    d.rows.forEach((r) => r.classList.add("shiftRow"));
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
    const edge = Math.min(74, innerHeight / 6);
    const speed =
      Math.max(0, edge - d.y) - Math.max(0, d.y - innerHeight + edge + 30);
    if (speed) {
      window.scrollBy(
        0,
        -Math.sign(speed) * Math.min(16, Math.ceil(Math.abs(speed) / 4)),
      );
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
          lift(d);
          d.source?.classList.add("dragging");
          d.frame = requestAnimationFrame(scroll);
        }
        d.x = e.clientX;
        d.y = e.clientY;
        track(d);
      }}
      onPointerUp={(e) => {
        const d = drag.current;
        if (!d) return;
        if (moved.current) {
          d.x = e.clientX;
          d.y = e.clientY;
          track(d);
        }
        const target = d.target;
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
