"use client";

import { useBenchlog } from "@/context/BenchlogProvider";
import { Button } from "./Button";

export function Toast() {
  const { toast, undoLast } = useBenchlog();
  if (!toast) return null;
  return (
    <div className="toast" role="status" aria-live="polite">
      <span>{toast.msg}</span>
      {toast.canUndo && (
        <Button size="sm" onClick={undoLast}>
          Undo
        </Button>
      )}
    </div>
  );
}
