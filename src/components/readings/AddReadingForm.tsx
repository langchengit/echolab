"use client";

import { useState, type FormEvent, type RefObject } from "react";
import type { GroupId, PendingReading } from "@/types";
import { useBenchlog } from "@/context/BenchlogProvider";
import { SAMPLES } from "@/lib/config";
import { isLive } from "@/lib/readings";
import { parseReading } from "@/lib/parse";
import { Button } from "@/components/ui/Button";
import { Icon } from "@/components/ui/Icon";

interface Props {
  group: GroupId;
  text: string;
  onTextChange: (t: string) => void;
  inputRef: RefObject<HTMLInputElement | null>;
}

/** Student-only: type or dictate a reading. Asks for the sample if it was left out. */
export function AddReadingForm({ group, text, onTextChange, inputRef }: Props) {
  const { entries, addReading } = useBenchlog();
  const [error, setError] = useState("");
  const [pending, setPending] = useState<PendingReading | null>(null);

  function handle(res: ReturnType<typeof addReading>) {
    if ("error" in res) return setError(res.error);
    setError("");
    if ("needsSample" in res) return setPending(res.needsSample);
    setPending(null);
    inputRef.current?.focus();
  }

  function submit(ev: FormEvent) {
    ev.preventDefault();
    handle(addReading(parseReading(text)));
  }

  const missing = pending
    ? SAMPLES.filter((s) => !entries.some((e) => e.g === group && e.s === s && e.tp === pending.tp && isLive(e)))
    : [];

  return (
    <form className="card" onSubmit={submit}>
      <div className="add">
        <label htmlFor="say" className="muted" style={{ display: "flex", alignItems: "center", gap: 8 }}>
          <Icon name="mic" />
          <span>Say it in VoiceOS, or type it</span>
        </label>
        <input
          id="say"
          ref={inputRef}
          type="text"
          autoComplete="off"
          placeholder="Sample 6 at 20 min, zero point four seven"
          value={text}
          onChange={(e) => onTextChange(e.target.value)}
        />
        <Button variant="primary" type="submit">
          Add reading
        </Button>
      </div>
      <div className="err" role="alert" style={{ padding: "0 12px" }}>
        {error}
      </div>
      {pending && (
        <div className="followup">
          <span>
            Which sample was <span className="num">{pending.v.toFixed(2)}</span> at {pending.tp} min?
          </span>
          {(missing.length ? missing : SAMPLES).map((s) => (
            <Button key={s} size="sm" onClick={() => handle(addReading({ s, tp: pending.tp, v: pending.v }))}>
              S{s}
            </Button>
          ))}
          <Button size="sm" onClick={() => setPending(null)}>
            Cancel
          </Button>
        </div>
      )}
    </form>
  );
}
