"use client";

import type { WhatsappHealthSummary } from "@zeke/whatsapp";
import { RiFileList3Line, RiWhatsappLine } from "@remixicon/react";
import { useState, useTransition } from "react";
import { provisionWhatsappTemplate, sendTestWhatsapp } from "@/app/actions";
import { Button } from "@/components/base/buttons/button";
import { ReviewBadge } from "@/components/zeke/orchestra";

export interface WhatsAppTestTarget {
  id: string;
  name: string;
  phone: string;
  windowOpen: boolean;
}

/**
 * Live WhatsApp delivery test for suppliers with a configured phone number, showing whether each
 * supplier's 24-hour customer-service window is currently open or needs an approved template.
 */
/** Meta's health-status entity types, in the words a business owner uses. */
const ENTITY_LABEL: Record<string, string> = {
  PHONE_NUMBER: "Phone number",
  WABA: "WhatsApp account",
  BUSINESS: "Business",
  APP: "App",
};

function entityLabel(type: string): string {
  return ENTITY_LABEL[type.toUpperCase()] ?? "WhatsApp";
}

/** Meta's suggested fix, else its description; the generic fallback names the raw entity type, so drop it. */
function blockerText(b: { entityType: string; solution?: string; description: string }): string {
  if (b.solution) return b.solution;
  return b.description.startsWith("Messaging is blocked on") ? "Messaging is blocked." : b.description;
}

export function WhatsAppSettings({
  targets,
  whatsappLive,
  health,
}: {
  targets: WhatsAppTestTarget[];
  whatsappLive: boolean;
  health?: WhatsappHealthSummary;
}) {
  const [activeId, setActiveId] = useState<string>();
  const [notice, setNotice] = useState<{ ok: boolean; text: string }>();
  const [pending, start] = useTransition();

  const checkTemplate = () => {
    setActiveId("template");
    start(async () => {
      setNotice(undefined);
      const res = await provisionWhatsappTemplate();
      setActiveId(undefined);
      setNotice(
        res.ok
          ? {
              ok: true,
              text: `${res.created ? "Created" : "Template"} ${res.name ?? "zeke_rfq"} [${res.language ?? "en_US"}]: ${res.status ?? "OK"}.`,
            }
          : { ok: false, text: res.error ?? "Couldn't check or create the WhatsApp template." },
      );
    });
  };

  const sendTest = (target: WhatsAppTestTarget) => {
    setActiveId(target.id);
    start(async () => {
      setNotice(undefined);
      const res = await sendTestWhatsapp(target.id);
      setActiveId(undefined);
      setNotice(
        !res.ok
          ? { ok: false, text: res.error ?? "WhatsApp didn't accept the test." }
          : res.simulated
            ? { ok: false, text: `Simulated, not sent: ${res.reason ?? "WhatsApp is off"}.` }
            : {
                ok: true,
                text: `Sent to ${target.name} (${target.phone})${res.messageId ? ` · id ${res.messageId}` : ""}.`,
              },
      );
    });
  };

  return (
    <section id="whatsapp-test" className="flex scroll-mt-6 flex-col gap-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex min-w-0 flex-1 flex-col gap-1">
          <h2 className="text-headline-semibold text-text-primary">WhatsApp delivery check</h2>
          <p className="text-body-2-regular text-text-secondary">
            Send a live WhatsApp test message to a supplier number on file to confirm Meta Cloud API permissions and delivery.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {health ? (
            <ReviewBadge
              tone={health.canSend === "BLOCKED" ? "error" : health.canSend === "AVAILABLE" ? "success" : "neutral"}
            >
              {health.canSend === "AVAILABLE"
                ? "Meta health: Ready"
                : health.canSend === "BLOCKED"
                  ? "Meta health: Blocked"
                  : health.canSend === "LIMITED"
                    ? "Meta health: Limited"
                    : "Meta health: Unknown"}
            </ReviewBadge>
          ) : null}
          <Button
            size="small"
            variant="secondary"
            leadingIcon={RiFileList3Line}
            disabled={pending || !whatsappLive}
            onClick={checkTemplate}
          >
            {pending && activeId === "template" ? "Checking..." : "Check / create zeke_rfq template"}
          </Button>
        </div>
      </div>
      <div className="flex flex-col gap-3 rounded-xl border border-border-button-default bg-background-primary-default p-4 shadow-card">
        {health && health.blockers.length > 0 ? (
          <div
            role="alert"
            className="flex flex-col gap-1 rounded-lg border border-border-error-default bg-background-secondary-default p-3"
          >
            <span className="text-body-2-medium text-text-error-primary">
              Meta blocked business-initiated WhatsApp sending
            </span>
            {health.blockers.map((b, idx) => (
              <p key={`${b.entityType}-${b.entityId}-${idx}`} className="text-caption-1-regular text-text-secondary">
                {entityLabel(b.entityType)}: {blockerText(b)}
              </p>
            ))}
          </div>
        ) : null}
        <ul className="flex flex-col divide-y divide-separator-border">
          {targets.map((target) => (
            <li key={target.id} className="flex flex-wrap items-center gap-2 py-2.5 first:pt-0 last:pb-0">
              <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                <span className="truncate text-body-2-medium text-text-primary">{target.name}</span>
                <bdi dir="ltr" className="truncate font-mono text-caption-1-regular text-text-secondary">
                  {target.phone}
                </bdi>
              </div>
              <ReviewBadge tone={target.windowOpen ? "success" : "neutral"}>
                {target.windowOpen ? "24h window open" : "Template needed"}
              </ReviewBadge>
              <Button
                size="small"
                variant="secondary"
                leadingIcon={RiWhatsappLine}
                disabled={pending || !whatsappLive}
                onClick={() => sendTest(target)}
              >
                {pending && activeId === target.id ? "Sending..." : "Send test"}
              </Button>
            </li>
          ))}
          {targets.length === 0 ? (
            <li className="py-2 text-body-2-regular text-text-secondary">
              No suppliers with a real WhatsApp number on file yet.
            </li>
          ) : null}
        </ul>
        {!whatsappLive ? (
          <p className="text-caption-1-regular text-text-error-primary">
            WhatsApp is switched off on this server, so tests are simulated.
          </p>
        ) : null}
      </div>
      {notice ? (
        <p
          role={notice.ok ? "status" : "alert"}
          className={notice.ok ? "text-body-2-regular text-state-success-text" : "text-body-2-regular text-text-error-primary"}
        >
          {notice.text}
        </p>
      ) : null}
    </section>
  );
}
