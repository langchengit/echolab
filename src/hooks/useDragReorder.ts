"use client";

import { useRef, useState, type DragEvent } from "react";

/** Returns props to spread on each draggable item; calls onMove(fromKey, toKey) on drop. */
export function useDragReorder(onMove: (from: string, to: string) => void) {
  const from = useRef<string | null>(null);
  const [over, setOver] = useState<string | null>(null);
  const reset = () => {
    from.current = null;
    setOver(null);
  };

  return (key: string) => ({
    draggable: true,
    "data-dragover": over === key || undefined,
    onDragStart: (e: DragEvent) => {
      from.current = key;
      e.dataTransfer.effectAllowed = "move";
      e.dataTransfer.setData("text/plain", key);
    },
    onDragOver: (e: DragEvent) => {
      if (from.current == null) return;
      e.preventDefault();
      setOver(key);
    },
    onDrop: (e: DragEvent) => {
      e.preventDefault();
      if (from.current && from.current !== key) onMove(from.current, key);
      reset();
    },
    onDragEnd: reset,
  });
}
