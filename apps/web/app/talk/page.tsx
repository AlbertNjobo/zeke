import type { Metadata } from "next";
import { AppShell } from "@/components/zeke/app-shell";
import { BrowserVoiceCall } from "@/components/zeke/browser-voice-call";
import { VoiceCall } from "@/components/zeke/voice-call";

export const metadata: Metadata = { title: "Talk to Zeke" };

/**
 * Talk to Zeke out loud, backed by the same eve agent as chat. Free by default: the browser's own
 * speech recognition and voice. With ZEKE_VOICE_ENABLED=1 (and AI Gateway credits) it uses GPT-Live-1,
 * which sounds natural and can be interrupted mid-sentence; `?voice=free` forces the free one.
 */
export default async function TalkPage({ searchParams }: { searchParams: Promise<{ voice?: string }> }) {
  const { voice } = await searchParams;
  const live = process.env.ZEKE_VOICE_ENABLED === "1" && voice !== "free";
  return <AppShell zekeState="idle">{live ? <VoiceCall /> : <BrowserVoiceCall />}</AppShell>;
}
