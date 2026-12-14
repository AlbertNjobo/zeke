"use client";

import { BuiltinActionType, Renderer, type ActionEvent } from "@openuidev/react-lang";
import { ThemeProvider } from "@openuidev/react-ui";
import { RiArrowUpLine, RiBarChartBoxLine, RiRefreshLine, RiSparkling2Line, RiStopFill } from "@remixicon/react";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { useThemeMode } from "@/components/application/theme/theme-toggle";
import { Button } from "@/components/base/buttons/button";
import { Input } from "@/components/base/input/input";
import { ZekeBorderBeam, ZekeThinkingOrb } from "@/components/zeke/libraries-fx";
import { library } from "@/lib/openui";
import { zekeOpenUiDarkTheme, zekeOpenUiLightTheme } from "@/lib/openui-theme";

interface InsightTurn {
  id: string;
  prompt: string;
  response: string;
  error?: string;
}

const STARTER_PROMPTS = [
  {
    label: "Spend & guardrail breakdown",
    prompt: "Build an executive overview of our current spend, open purchase orders, and any items blocked by our per-order spend cap.",
  },
  {
    label: "Supplier performance",
    prompt: "Compare our suppliers by on-time delivery rate, reply speed, channel, and order volume with a table and chart.",
  },
  {
    label: "Stock risk & reorder forecast",
    prompt: "Show tracked stock items ranked by days remaining before stockout, highlighting items below reorder point.",
  },
  {
    label: "Compare active quotes",
    prompt: "Compare all quotes across our open purchases, highlighting the best value that meets each deadline.",
  },
];

function toModelMessage(event: ActionEvent): string {
  const lines = [`User clicked: ${event.humanFriendlyMessage}`];
  if (event.formState && Object.keys(event.formState).length > 0) {
    lines.push(`Form values: ${JSON.stringify(event.formState)}`);
  }
  return lines.join("\n");
}

export function InsightsWorkspace({ hasApiKey, companyName }: { hasApiKey: boolean; companyName: string }) {
  const mode = useThemeMode();
  const router = useRouter();
  const [input, setInput] = useState("");
  const [turns, setTurns] = useState<InsightTurn[]>([]);
  const [streamingId, setStreamingId] = useState<string | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  async function runPrompt(promptText: string, displayLabel?: string) {
    const clean = promptText.trim();
    if (!clean || streamingId) return;

    const turnId = `insight-${Date.now()}`;
    const history = turns
      .filter((t) => t.response.trim().length > 0 && !t.error)
      .flatMap((t) => [
        { role: "user" as const, content: t.prompt },
        { role: "assistant" as const, content: t.response },
      ]);

    const nextTurn: InsightTurn = {
      id: turnId,
      prompt: displayLabel ?? clean,
      response: "",
    };
    setTurns((prev) => [...prev, nextTurn]);
    setStreamingId(turnId);
    setInput("");

    const controller = new AbortController();
    abortRef.current = controller;

    try {
      const res = await fetch("/api/insights", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          messages: [...history, { role: "user", content: clean }],
        }),
        signal: controller.signal,
      });

      if (!res.ok) {
        let message = `Request failed (${res.status}).`;
        try {
          const data = (await res.json()) as { error?: string };
          if (data.error) message = data.error;
        } catch {
          // keep fallback
        }
        setTurns((prev) => prev.map((t) => (t.id === turnId ? { ...t, error: message } : t)));
        return;
      }

      const reader = res.body?.getReader();
      if (!reader) {
        setTurns((prev) => prev.map((t) => (t.id === turnId ? { ...t, error: "Empty response stream." } : t)));
        return;
      }

      const decoder = new TextDecoder();
      let acc = "";
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        acc += decoder.decode(value, { stream: true });
        const snapshot = acc;
        setTurns((prev) => prev.map((t) => (t.id === turnId ? { ...t, response: snapshot } : t)));
      }
      acc += decoder.decode();
      if (acc) {
        setTurns((prev) => prev.map((t) => (t.id === turnId ? { ...t, response: acc } : t)));
      }
    } catch (err) {
      if ((err as Error)?.name !== "AbortError") {
        setTurns((prev) =>
          prev.map((t) =>
            t.id === turnId
              ? { ...t, error: err instanceof Error ? err.message : "Could not generate insight." }
              : t,
          ),
        );
      }
    } finally {
      setStreamingId(null);
      abortRef.current = null;
    }
  }

  function handleAction(event: ActionEvent) {
    if (event.type === BuiltinActionType.ContinueConversation) {
      void runPrompt(toModelMessage(event), event.humanFriendlyMessage);
    } else if (event.type === BuiltinActionType.OpenUrl) {
      const url = String(event.params?.url ?? "");
      if (url.startsWith("/")) {
        router.push(url);
      } else if (/^https?:\/\//i.test(url)) {
        window.open(url, "_blank", "noopener,noreferrer");
      }
    }
  }

  return (
    <div className="flex flex-col gap-6">
      {!hasApiKey ? (
        <div
          role="note"
          className="flex flex-col gap-1.5 rounded-xl border border-border-button-default bg-background-secondary-default p-4 text-body-2-regular text-text-secondary"
        >
          <span className="text-body-2-semibold text-text-primary">Connect OpenUI Gateway to generate live views</span>
          <p>
            Run <code className="rounded bg-background-primary-default px-1.5 py-0.5 font-mono text-caption-1-regular text-text-primary">npx @openuidev/cli@latest generate-api-key</code> in your terminal or create a key in the{" "}
            <a
              href="https://console.thesys.dev/keys"
              target="_blank"
              rel="noreferrer"
              className="text-accent-700 underline"
            >
              Thesys Console
            </a>{" "}
            and save it as <code className="rounded bg-background-primary-default px-1.5 py-0.5 font-mono text-caption-1-regular text-text-primary">THESYS_API_KEY</code> in <code className="font-mono text-caption-1-regular">.env.local</code>, then restart the dev server.
          </p>
        </div>
      ) : null}

      <section className="flex flex-col gap-3 rounded-xl border border-border-button-default bg-background-primary-default p-4.5 shadow-card">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void runPrompt(input);
          }}
          className="flex flex-col gap-2.5 sm:flex-row sm:items-end"
        >
          <Input
            aria-label="Ask Zeke Insights"
            placeholder={`Ask for a live chart, breakdown, or forecast for ${companyName}…`}
            value={input}
            onChange={setInput}
            className="flex-1"
          />
          {streamingId ? (
            <Button
              type="button"
              variant="secondary"
              leadingIcon={RiStopFill}
              onClick={() => abortRef.current?.abort()}
            >
              Stop
            </Button>
          ) : (
            <Button type="submit" leadingIcon={RiArrowUpLine} disabled={!input.trim()}>
              Generate
            </Button>
          )}
        </form>

        <div className="flex flex-wrap items-center gap-2">
          {STARTER_PROMPTS.map((item) => (
            <button
              key={item.label}
              type="button"
              disabled={Boolean(streamingId)}
              onClick={() => void runPrompt(item.prompt, item.label)}
              className="inline-flex items-center gap-1.5 rounded-full border border-border-button-default bg-background-secondary-default px-3 py-1 text-caption-1-medium text-text-secondary outline-none transition-colors duration-150 hover:border-border-button-hover hover:text-text-primary focus-visible:ring-2 focus-visible:ring-border-focus-ring disabled:opacity-50"
            >
              <RiSparkling2Line className="size-3.5 text-accent-600" aria-hidden />
              {item.label}
            </button>
          ))}
          {turns.length > 0 && !streamingId ? (
            <button
              type="button"
              onClick={() => setTurns([])}
              className="ms-auto inline-flex items-center gap-1 text-caption-1-medium text-text-tertiary outline-none hover:text-text-primary focus-visible:ring-2 focus-visible:ring-border-focus-ring"
            >
              <RiRefreshLine className="size-3.5" aria-hidden />
              Clear
            </button>
          ) : null}
        </div>
      </section>

      {turns.length === 0 ? (
        <div className="flex flex-col items-center gap-2 rounded-xl border border-dashed border-separator-border px-6 py-12 text-center">
          <RiBarChartBoxLine className="size-7 text-foreground-icon-tertiary" aria-hidden />
          <p className="text-body-medium text-text-primary">Interactive procurement analytics, generated on demand</p>
          <p className="max-w-md text-body-2-regular text-text-secondary">
            Pick a starter above or ask any question about spend, suppliers, stock levels, or active quotes. OpenUI builds live tables and charts directly from Zeke&apos;s current data.
          </p>
        </div>
      ) : (
        <ThemeProvider
          mode={mode}
          lightTheme={zekeOpenUiLightTheme}
          darkTheme={zekeOpenUiDarkTheme}
          cssSelector=".zeke-openui-scope"
        >
          <div className="zeke-openui-scope flex flex-col gap-5">
            {turns.map((turn) => {
              const isStreaming = streamingId === turn.id;
              return (
                <ZekeBorderBeam
                  key={turn.id}
                  size="sm"
                  colorVariant="sunset"
                  strength={0.35}
                  active={isStreaming}
                  borderRadius={12}
                >
                  <article className="flex flex-col gap-3 rounded-xl border border-border-button-default bg-background-primary-default p-5 shadow-card">
                    <div className="flex items-center justify-between gap-2 border-b border-separator-border pb-2.5">
                      <h2 className="text-body-medium text-text-primary">{turn.prompt}</h2>
                      {isStreaming ? (
                        <span className="inline-flex items-center gap-2 text-caption-1-medium text-accent-700">
                          <ZekeThinkingOrb size={20} state="composing" />
                          Streaming live UI…
                        </span>
                      ) : null}
                    </div>

                    {turn.error ? (
                      <p role="alert" className="text-body-2-regular text-text-error-primary">
                        {turn.error}
                      </p>
                    ) : (
                      <Renderer
                        response={turn.response}
                        library={library}
                        isStreaming={isStreaming}
                        onAction={handleAction}
                      />
                    )}
                  </article>
                </ZekeBorderBeam>
              );
            })}
          </div>
        </ThemeProvider>
      )}
    </div>
  );
}
