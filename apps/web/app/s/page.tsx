import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { AgentChat } from "@/app/_components/agent-chat";
import { AppShell } from "@/components/zeke/app-shell";

export const metadata: Metadata = { title: "New chat" };

export const dynamic = "force-dynamic";

/** The conversation Today's box opens into. Without a message there is nothing to show, so it goes back to the box. */
export default async function NewSessionPage({ searchParams }: { readonly searchParams: Promise<{ q?: string }> }) {
  const { q } = await searchParams;
  if (!q?.trim()) redirect("/");
  return (
    <AppShell zekeState="thinking" live={false}>
      <AgentChat key={q} sessionless initialPrompt={q} backHref="/" backLabel="Today" />
    </AppShell>
  );
}
