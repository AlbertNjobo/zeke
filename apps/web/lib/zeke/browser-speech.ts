/**
 * The browser's own speech: Web Speech recognition to hear the buyer and speechSynthesis to answer.
 * Both are free and need no key. Recognition runs in Chrome, Edge and Safari (Chrome sends the audio
 * to Google's speech service); Firefox has no recognition, so the page says so.
 */

interface RecognitionAlternative {
  readonly transcript: string;
}
interface RecognitionResult {
  readonly isFinal: boolean;
  readonly 0: RecognitionAlternative;
}
interface RecognitionEvent {
  readonly resultIndex: number;
  readonly results: ArrayLike<RecognitionResult>;
}
interface RecognitionErrorEvent {
  readonly error: string;
}
export interface Recognition {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  onresult: ((event: RecognitionEvent) => void) | null;
  onerror: ((event: RecognitionErrorEvent) => void) | null;
  onend: (() => void) | null;
  start(): void;
  stop(): void;
  abort(): void;
}
type RecognitionConstructor = new () => Recognition;

function recognitionConstructor(): RecognitionConstructor | undefined {
  if (typeof window === "undefined") return undefined;
  const w = window as unknown as { SpeechRecognition?: RecognitionConstructor; webkitSpeechRecognition?: RecognitionConstructor };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition;
}

export function speechSupported(): { listen: boolean; speak: boolean } {
  return {
    listen: recognitionConstructor() !== undefined,
    speak: typeof window !== "undefined" && "speechSynthesis" in window,
  };
}

/** Errors that mean "nothing was said" rather than a real failure. */
const QUIET_ERRORS = new Set(["no-speech", "aborted"]);

const ERROR_TEXT: Record<string, string> = {
  "not-allowed": "Microphone access was blocked. Allow the microphone for this site and start again.",
  "service-not-allowed": "This browser won't run speech recognition here. Try Chrome or Edge.",
  "audio-capture": "No microphone was found.",
  network: "Speech recognition needs an internet connection.",
};

/**
 * Listens until stopped. Chrome ends a recognition session after a stretch of silence, so it restarts
 * itself while `wanted`. Finished phrases are joined and handed over once the buyer pauses.
 */
export class Listener {
  private recognition: Recognition | undefined;
  private wanted = false;
  private pending: string[] = [];
  private timer: ReturnType<typeof setTimeout> | undefined;

  constructor(
    private readonly handlers: {
      /** A whole utterance, after the buyer pauses. */
      readonly onUtterance: (text: string) => void;
      /** What is being heard right now, for the live caption. */
      readonly onInterim: (text: string) => void;
      readonly onError: (message: string) => void;
    },
    private readonly pauseMs = 900,
    private readonly lang = "en-US",
  ) {}

  start(): void {
    const Ctor = recognitionConstructor();
    if (!Ctor) {
      this.handlers.onError("This browser can't listen. Use Chrome, Edge or Safari.");
      return;
    }
    this.wanted = true;
    if (this.recognition) return;
    const r = new Ctor();
    r.continuous = true;
    r.interimResults = true;
    r.lang = this.lang;
    r.onresult = (event) => {
      let interim = "";
      for (let i = event.resultIndex; i < event.results.length; i++) {
        const result = event.results[i]!;
        const text = result[0].transcript;
        if (result.isFinal) this.pending.push(text.trim());
        else interim += text;
      }
      this.handlers.onInterim([...this.pending, interim.trim()].filter(Boolean).join(" "));
      this.schedule();
    };
    r.onerror = (event) => {
      if (QUIET_ERRORS.has(event.error)) return;
      this.wanted = false;
      this.handlers.onError(ERROR_TEXT[event.error] ?? `Speech recognition stopped (${event.error}).`);
    };
    r.onend = () => {
      this.recognition = undefined;
      if (this.wanted) this.start();
    };
    this.recognition = r;
    try {
      r.start();
    } catch {
      // Already started: Chrome throws if start() races a restart.
    }
  }

  /** Stops listening; anything half-heard is dropped. */
  stop(): void {
    this.wanted = false;
    this.pending = [];
    if (this.timer) clearTimeout(this.timer);
    this.handlers.onInterim("");
    this.recognition?.abort();
    this.recognition = undefined;
  }

  private schedule(): void {
    if (this.timer) clearTimeout(this.timer);
    this.timer = setTimeout(() => {
      const text = this.pending.join(" ").trim();
      this.pending = [];
      this.handlers.onInterim("");
      if (text) this.handlers.onUtterance(text);
    }, this.pauseMs);
  }
}

function pickVoice(): SpeechSynthesisVoice | undefined {
  const voices = window.speechSynthesis.getVoices().filter((v) => v.lang.toLowerCase().startsWith("en"));
  const score = (v: SpeechSynthesisVoice) =>
    (/natural|neural|online/i.test(v.name) ? 4 : 0) + (/google/i.test(v.name) ? 2 : 0) + (/en-(gb|us)/i.test(v.lang) ? 1 : 0);
  return voices.sort((a, b) => score(b) - score(a))[0];
}

/**
 * Speaks queued text a sentence at a time (Chrome cuts long utterances off after about 15 seconds)
 * and reports when it starts and stops, so the page can stop listening while Zeke talks.
 */
export class Speaker {
  private queue: string[] = [];
  private speaking = false;

  constructor(private readonly onSpeakingChange: (speaking: boolean) => void) {}

  say(text: string): void {
    const sentences = text.match(/[^.!?]+[.!?]*/g)?.map((s) => s.trim()).filter(Boolean) ?? [text];
    this.queue.push(...sentences);
    if (!this.speaking) this.next();
  }

  /** Stops talking now, for when the buyer interrupts. */
  stop(): void {
    this.queue = [];
    window.speechSynthesis.cancel();
    this.set(false);
  }

  private next(): void {
    const text = this.queue.shift();
    if (!text) {
      this.set(false);
      return;
    }
    this.set(true);
    const utterance = new SpeechSynthesisUtterance(text);
    const voice = pickVoice();
    if (voice) utterance.voice = voice;
    utterance.rate = 1.05;
    utterance.onend = () => this.next();
    utterance.onerror = () => this.next();
    window.speechSynthesis.speak(utterance);
  }

  private set(speaking: boolean): void {
    if (this.speaking === speaking) return;
    this.speaking = speaking;
    this.onSpeakingChange(speaking);
  }
}
