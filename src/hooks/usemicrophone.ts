"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";

type SpeechRecognitionResultLike = {
  isFinal: boolean;
  0: { transcript: string };
};

type SpeechRecognitionEventLike = {
  resultIndex: number;
  results: ArrayLike<SpeechRecognitionResultLike>;
};

type SpeechRecognitionLike = {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  maxAlternatives: number;
  onresult: ((event: SpeechRecognitionEventLike) => void) | null;
  onerror: ((event: unknown) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
};

type SpeechRecognitionCtor = new () => SpeechRecognitionLike;

function getSpeechRecognitionCtor(): SpeechRecognitionCtor | null {
  const anyWindow = window as unknown as Record<string, unknown>;
  const ctor = (anyWindow.SpeechRecognition ??
    anyWindow.webkitSpeechRecognition) as SpeechRecognitionCtor | undefined;
  return ctor ?? null;
}

export function useMicrophone() {
  const [isRecording, setIsRecording] = useState(false);
  const [transcript, setTranscriptState] = useState("");
  const [speechError, setSpeechError] = useState<string | null>(null);

  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);
  const shouldContinueRef = useRef(false);
  const finalTranscriptRef = useRef("");
  const manualOverrideRef = useRef(false);

  const isSpeechSupported = useMemo(() => {
    if (typeof window === "undefined") return false;
    return Boolean(getSpeechRecognitionCtor());
  }, []);

  const setTranscript = useCallback((value: string) => {
    manualOverrideRef.current = true;
    setTranscriptState(value);
  }, []);

  const ensureRecognition = useCallback(() => {
    if (!isSpeechSupported) return null;
    if (recognitionRef.current) return recognitionRef.current;

    const Ctor = getSpeechRecognitionCtor();
    if (!Ctor) return null;

    const recognition = new Ctor();
    recognition.lang = "zh-CN";
    recognition.continuous = true;
    recognition.interimResults = true;
    recognition.maxAlternatives = 1;

    recognition.onresult = (event) => {
      let interim = "";
      for (let i = event.resultIndex; i < event.results.length; i += 1) {
        const result = event.results[i];
        const text = (result?.[0]?.transcript ?? "").trim();
        if (!text) continue;
        if (result.isFinal) {
          finalTranscriptRef.current = `${finalTranscriptRef.current}${text} `;
        } else {
          interim = `${interim}${text} `;
        }
      }

      if (manualOverrideRef.current) return;
      const combined = `${finalTranscriptRef.current}${interim}`.trim();
      setTranscriptState(combined);
    };

    recognition.onerror = (event) => {
      const message =
        typeof event === "object" && event
          ? String((event as { error?: unknown }).error ?? "unknown")
          : "unknown";
      setSpeechError(message);
      shouldContinueRef.current = false;
      setIsRecording(false);
    };

    recognition.onend = () => {
      if (!shouldContinueRef.current) {
        setIsRecording(false);
        return;
      }
      try {
        recognition.start();
      } catch {
        setIsRecording(false);
      }
    };

    recognitionRef.current = recognition;
    return recognition;
  }, [isSpeechSupported]);

  const startRecording = useCallback(() => {
    setSpeechError(null);
    manualOverrideRef.current = false;
    finalTranscriptRef.current = "";
    setTranscriptState("");
    shouldContinueRef.current = true;

    const recognition = ensureRecognition();
    if (recognition) {
      try {
        recognition.start();
      } catch {
        setSpeechError("start_failed");
        shouldContinueRef.current = false;
        setIsRecording(true);
        return;
      }
      setIsRecording(true);
      return;
    }

    setIsRecording(true);
  }, [ensureRecognition]);

  const stopRecording = useCallback(() => {
    shouldContinueRef.current = false;
    setIsRecording(false);
    const recognition = recognitionRef.current;
    if (recognition) {
      try {
        recognition.stop();
      } catch {
        try {
          recognition.abort();
        } catch {}
      }
    }
  }, []);

  const toggleRecording = useCallback(() => {
    if (isRecording) stopRecording();
    else startRecording();
  }, [isRecording, startRecording, stopRecording]);

  useEffect(() => {
    return () => {
      shouldContinueRef.current = false;
      const recognition = recognitionRef.current;
      if (recognition) {
        try {
          recognition.abort();
        } catch {}
      }
      recognitionRef.current = null;
    };
  }, []);

  return {
    isRecording,
    transcript,
    toggleRecording,
    stopRecording,
    setTranscript,
    isSpeechSupported,
    speechError,
  };
}

