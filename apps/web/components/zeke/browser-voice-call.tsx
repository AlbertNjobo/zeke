"use client";

import { RiCloseLine, RiLoader4Line, RiMicLine, RiMicOffLine, RiPhoneLine, RiVolumeMuteLine } from "@remixicon/react";
import { useEveAgent } from "eve/react";
import { useCallback, useEffect, useRef, useState } from "react";
import { WEB_CHAT_AGENT } from "@/app/eve-agent";
import { Button } from "@/components/base/buttons/button";
import { type VoiceTurn, VoiceTranscript } from "@/components/zeke/voice-transcript";
import { Listener, Speaker, speechSupported } from "@/lib/zeke/browser-speech";
import { VoiceDelegate } from "@/lib/zeke/voice-delegate";

type Phase = "idle" | "listening" | "thinking" | "speaking" | "muted";

const PHASE_TEXT: Record<Phase, string> = {
  idle: "Free voice: uses your browser's speech, no account or key needed.",
  listening: "Listening. Talk naturally and pause when you're done.",
  thinking: "Working on it…",
  speaking: "Zeke is talking. Tap Stop to interrupt.",
  muted: "Microphone off.",
};

/**
 * Talk to Zeke for free: the browser hears the buyer (Web Speech recognition) and reads Zeke's replies
 * aloud (speechSynthesis). The same eve agent does the work through the same VoiceDelegate as the
 * GPT-Live-1 call, so approvals still go through eve's prompts: say the choice's name or tap it.
 */
export function BrowserVoiceCall() {
  const [active, setActive] = useState(false);
  const [phase, setPhase] = useState<Phase>("idle");
  const [error, setError] = useState<string | null>(null);
  const [turns, setTurns] = useState<readonly VoiceTurn[]>([]);
  const [anchors, setAnchors] = useState<readonly number[]>([]);
  const [live, setLive] = useState("");
  const [working, setWorking] = useState<string | null>(null);
  const [supported, setSupported] = useState<{ listen: boolean; speak: boolean } | null>(null);

  const turnsRef = useRef<VoiceTurn[]>([]);
  const delegateRef = useRef<VoiceDelegate | null>(null);
  const listenerRef = useRef<Listener | null>(null);
  const speakerRef = useRef<Speaker | null>(null);
  const mutedRef = useRef(false);
  const activeRef = useRef(false);
  const requestRef = useRef(0);

  useEffect(() => setSupported(speechSupported()), []);

  const agent = useEveAgent({
    agent: WEB_CHAT_AGENT,
    onError: (cause) => {
      setError(cause.message);
      delegateRef.current?.fail();
    },
    onEvent: (event) => delegateRef.current?.observe(event),
    onFinish: () => {
      setWorking(null);
      delegateRef.current?.settled();
    },
  });

  const addTurn = useCallback((speaker: VoiceTurn["speaker"], text: string) => {
    turnsRef.current = [...turnsRef.current, { speaker, text }];
    setTurns(turnsRef.current);
  }, []);

  /** Listen again unless Zeke is talking, the mic is off, or the call ended. */
  const resumeListening = useCallback(() => {
    if (!activeRef.current || mutedRef.current) return;
    listenerRef.current?.start();
    setPhase("listening");
  }, []);

  const endCall = useCallback(async () => {
    activeRef.current = false;
    setActive(false);
    listenerRef.current?.stop();
    speakerRef.current?.stop();
    const delegate = delegateRef.current;
    delegateRef.current = null;
    await delegate?.dispose();
    setPhase("idle");
    setWorking(null);
    setLive("");
  }, []);

  useEffect(() => () => void endCall(), [endCall]);

  function startCall() {
    setError(null);
    agent.newSession();
    turnsRef.current = [];
    setTurns([]);
    setAnchors([]);
    mutedRef.current = false;

    speakerRef.current = new Speaker((speaking) => {
      if (speaking) {
        // Stop listening while Zeke talks, or the mic hears the speaker and answers itself.
        listenerRef.current?.stop();
        setPhase("speaking");
      } else resumeListening();
    });

    listenerRef.current = new Listener({
      onInterim: setLive,
      onError: (message) => {
        setError(message);
        setPhase("muted");
      },
      onUtterance: (text) => {
        const at = turnsRef.current.length;
        addTurn("user", text);
        const id = `say-${++requestRef.current}`;
        if (delegateRef.current?.delegate(id, text)) setAnchors((current) => [...current, at]);
        setPhase("thinking");
      },
    });

    delegateRef.current = new VoiceDelegate({
      agent: { cancel: agent.cancel, respond: agent.respond, send: agent.send },
      voice: "direct",
      appendContext: async (_id, channel, content) => {
        if (channel === "thinking") {
          setWorking(content);
          return;
        }
        addTurn("assistant", content);
        speakerRef.current?.say(content);
      },
    });

    activeRef.current = true;
    setActive(true);
    resumeListening();
  }

  function toggleMute() {
    mutedRef.current = !mutedRef.current;
    if (mutedRef.current) {
      listenerRef.current?.stop();
      setPhase("muted");
    } else resumeListening();
  }

  const unsupported = supported !== null && (!supported.listen || !supported.speak);
  const muted = phase === "muted";

  return (
    <div className="flex min-h-0 w-full flex-1 flex-col">
      <VoiceTranscript
        agent={agent}
        turns={turns}
        anchors={anchors}
        live={live}
        empty={
          active ? null : (
            <div className="flex flex-col items-center gap-2 pt-16 text-center">
              <h1 className="text-title-2-medium text-text-primary">Talk to Zeke</h1>
              <p className="max-w-md text-body-regular text-text-secondary">
                Ask what needs restocking, compare quotes or approve a purchase out loud. Say a choice&apos;s name to answer
                Zeke, or tap it.
              </p>
            </div>
          )
        }
      />

      <div className="mx-auto flex w-full max-w-3xl flex-col items-center gap-3 px-4 pt-4 pb-6">
        {error ? (
          <p className="text-body-2-regular text-text-error-primary" role="alert">
            {error}
          </p>
        ) : unsupported ? (
          <p className="text-body-2-regular text-text-error-primary" role="alert">
            This browser can&apos;t {supported?.listen ? "speak" : "listen"}. Use Chrome, Edge or Safari for voice.
          </p>
        ) : null}
        <div className="flex items-center gap-3">
          {active ? (
            <>
              <Button
                variant="secondary"
                iconOnly
                leadingIcon={muted ? RiMicOffLine : RiMicLine}
                aria-label={muted ? "Turn microphone on" : "Turn microphone off"}
                onClick={toggleMute}
              />
              {phase === "speaking" ? (
                <Button variant="secondary" leadingIcon={RiVolumeMuteLine} onClick={() => speakerRef.current?.stop()}>
                  Stop
                </Button>
              ) : null}
              <Button variant="danger" leadingIcon={RiCloseLine} onClick={() => void endCall()}>
                End call
              </Button>
            </>
          ) : (
            <Button variant="primary" leadingIcon={RiPhoneLine} disabled={unsupported} onClick={startCall}>
              Start call
            </Button>
          )}
        </div>
        <p className="flex items-center gap-1.5 text-body-2-regular text-text-tertiary" aria-live="polite">
          {phase === "thinking" ? <RiLoader4Line className="size-4 animate-spin" aria-hidden /> : null}
          {phase === "thinking" && working ? working : PHASE_TEXT[phase]}
        </p>
      </div>
    </div>
  );
}
