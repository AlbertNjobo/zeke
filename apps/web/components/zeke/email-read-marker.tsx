"use client";

import { markEmailRead } from "@/app/actions";
import { useEffect, useRef } from "react";

/** Marks unread supplier messages as read when their thread is opened. */
export function EmailReadMarker({ messages }: { messages: { restockId: string; messageId: string }[] }) {
  const signature = JSON.stringify(messages);
  const ref = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    // On a phone the first thread is rendered but hidden behind the list: nobody has read it yet.
    if (!ref.current?.parentElement?.getClientRects().length) return;
    for (const message of JSON.parse(signature) as { restockId: string; messageId: string }[]) {
      void markEmailRead(message.restockId, message.messageId).catch(() => undefined);
    }
  }, [signature]);
  return <span ref={ref} hidden />;
}
