"use client";

import { RiArrowUpLine } from "@remixicon/react";
import Link from "next/link";
import { useState, useTransition } from "react";
import { messageZeke } from "@/app/actions";
import { Button } from "@/components/base/buttons/button";
import { InputBase, TextField } from "@/components/base/input/input";

/**
 * Talk to Zeke about this purchase without leaving it: change a quantity, ask why, add a supplier.
 * The message goes to the purchase's own session; Zeke's reply and any change land back here.
 */
export function AskZeke({ restockId, sessionId }: { restockId: string; sessionId?: string }) {
  const [value, setValue] = useState("");
  const [sent, setSent] = useState<{ ok: boolean; text: string; sessionId?: string }>();
  const [pending, startTransition] = useTransition();

  function send() {
    const text = value.trim();
    if (!text) return;
    startTransition(async () => {
      const res = await messageZeke(restockId, text);
      setSent(res.ok ? { ok: true, text: "Sent. Zeke will reply in the chat and update this page.", sessionId: res.sessionId } : { ok: false, text: res.error ?? "Zeke didn't get that." });
      if (res.ok) setValue("");
    });
  }

  const chatId = sent?.sessionId ?? sessionId;
  return (
    <div className="flex flex-col gap-1.5">
      <form
        onSubmit={(event) => {
          event.preventDefault();
          send();
        }}
        className="rounded-2xl border border-border-button-default bg-background-primary-default p-1.5 ps-4 focus-within:border-accent-300 focus-within:ring-2 focus-within:ring-border-focus-ring"
      >
        <TextField aria-label="Message Zeke about this purchase" value={value} onChange={setValue}>
          <InputBase
            placeholder="Ask Zeke about this purchase, e.g. “make it 150 boxes”…"
            fieldClassName="border-0 bg-transparent shadow-none px-0 focus-within:ring-0"
            className="text-body-regular"
            trailingAddon={<Button type="submit" iconOnly leadingIcon={RiArrowUpLine} aria-label="Send to Zeke" disabled={pending || !value.trim()} />}
          />
        </TextField>
      </form>
      <p role={sent && !sent.ok ? "alert" : "status"} className="flex flex-wrap gap-x-2 px-1 text-caption-1-regular text-text-secondary">
        {sent ? <span className={sent.ok ? "text-state-success-text" : "text-text-error-primary"}>{sent.text}</span> : null}
        {chatId ? (
          <Link href={`/s/${chatId}`} className="text-accent-700 hover:underline">
            Open the chat with Zeke
          </Link>
        ) : null}
      </p>
    </div>
  );
}
