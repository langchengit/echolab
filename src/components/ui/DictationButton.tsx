"use client";

import { useEffect, useRef, useState } from "react";
import { Button } from "./Button";

interface Recognition {
  lang: string;
  onresult: ((event: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
  onerror: (() => void) | null;
  onend: (() => void) | null;
  start(): void;
  abort(): void;
}

export function DictationButton({ label, onTranscript }: { label: string; onTranscript: (text: string) => void }) {
  const recognition = useRef<Recognition | null>(null);
  const [listening, setListening] = useState(false);
  const [message, setMessage] = useState("");

  useEffect(() => () => {
    if (!recognition.current) return;
    recognition.current.onend = null;
    recognition.current.onerror = null;
    recognition.current.onresult = null;
    recognition.current.abort();
  }, []);

  function start() {
    const browser = window as Window & {
      SpeechRecognition?: new () => Recognition;
      webkitSpeechRecognition?: new () => Recognition;
    };
    const Speech = browser.SpeechRecognition ?? browser.webkitSpeechRecognition;
    if (!Speech) {
      setMessage("This browser does not offer dictation here. You can use your device’s dictation.");
      return;
    }
    const input = new Speech();
    recognition.current = input;
    input.lang = document.documentElement.lang || "en";
    input.onresult = (event) => onTranscript(event.results[0][0].transcript.trim());
    input.onerror = () => setMessage("Dictation could not complete. Check microphone access and try again.");
    input.onend = () => setListening(false);
    setMessage("");
    try {
      input.start();
      setListening(true);
    } catch {
      setMessage("Could not start dictation.");
    }
  }

  return <div className="row">
    <Button size="sm" onClick={listening ? () => recognition.current?.abort() : start}>
      {listening ? "Stop listening" : label}
    </Button>
    {message && <span role="status" className="note">{message}</span>}
  </div>;
}
