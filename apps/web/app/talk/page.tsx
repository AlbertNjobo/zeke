import { AppShell } from "@/components/zeke/app-shell";
import { VoiceCall } from "@/components/zeke/voice-call";

/** Talk to Zeke out loud: a live voice call backed by the same eve agent as chat. */
export default function TalkPage() {
  return (
    <AppShell zekeState="idle">
      <VoiceCall />
    </AppShell>
  );
}
