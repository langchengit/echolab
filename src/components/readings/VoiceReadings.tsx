"use client";

import { useEffect, useState } from "react";
import type { GroupId } from "@/types";
import type { VoiceReading } from "@/lib/voiceReadings";

export function VoiceReadings({ course, group }: { course: string; group: GroupId }) {
  const [readings, setReadings] = useState<VoiceReading[]>([]);
  const [unavailable, setUnavailable] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    let loading = false;
    async function refresh() {
      if (loading || document.hidden) return;
      loading = true;
      try {
        const query = new URLSearchParams({ course, group });
        const result = await fetch(`/api/voice-readings?${query}`, { cache: "no-store", signal: controller.signal });
        if (!result.ok) throw new Error("Could not load voice readings");
        const latest = await result.json();
        if (!controller.signal.aborted) {
          setReadings(latest);
          setUnavailable(false);
        }
      } catch {
        if (!controller.signal.aborted) setUnavailable(true);
      } finally {
        loading = false;
      }
    }
    void refresh();
    const timer = window.setInterval(refresh, 10_000);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      controller.abort();
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, [course, group]);

  if (!readings.length && !unavailable) return null;
  return (
    <section aria-labelledby="voice-readings-title" className="card enrollment-form">
      <h2 id="voice-readings-title">VoiceOS readings</h2>
      {unavailable && <p role="status">VoiceOS readings are temporarily unavailable.</p>}
      <ul>
        {[...readings].reverse().map((reading) => (
          <li key={reading.id} className="py-2">
            <strong>Sample {reading.sample}</strong>{" "}
            {reading.timepoint !== undefined && <span>· {reading.timepoint} min</span>}
            {reading.absorbance !== undefined && <span> · Absorbance {reading.absorbance}</span>}
            {reading.observations && (
              <dl>
                {Object.entries(reading.observations).map(([field, value]) => (
                  <div key={field} className="row"><dt className="capitalize">{field}</dt><dd>{value}</dd></div>
                ))}
              </dl>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}
