"use client";

import { useEffect, useLayoutEffect, useRef } from "react";

/**
 * Close a popover when the pointer goes down outside `ref` or focus moves
 * (by keyboard) to something outside it. Switching windows keeps it open.
 * Returns an onBlur handler for the wrapper element.
 */
export function useDismiss(
  ref: React.RefObject<HTMLElement | null>,
  open: boolean,
  onClose: () => void
) {
  const onCloseRef = useRef(onClose);
  useLayoutEffect(() => {
    onCloseRef.current = onClose;
  });

  useEffect(() => {
    if (!open) return;
    function onPointerDown(e: PointerEvent) {
      if (!ref.current?.contains(e.target as Node)) onCloseRef.current();
    }
    document.addEventListener("pointerdown", onPointerDown);
    return () => document.removeEventListener("pointerdown", onPointerDown);
  }, [open, ref]);

  return (e: React.FocusEvent) => {
    const next = e.relatedTarget as Node | null;
    if (next && !ref.current?.contains(next)) onCloseRef.current();
  };
}
