"use client";

import { useEffect, useState, useTransition, type ReactNode } from "react";
import { findPlaceholders } from "@zeke/placeholders";
import { updateBusinessProfile, type BusinessProfileInput } from "@/app/actions";
import { Button } from "@/components/base/buttons/button";
import { Input } from "@/components/base/input/input";
import { UnsavedChangesGuard } from "@/components/zeke/unsaved-changes";

export function BusinessProfileForm({
  initial,
  currency,
  senderFromServer,
}: {
  initial: BusinessProfileInput;
  currency: string;
  /** The address Zeke really sends from when the server sets it; then the field is read-only. */
  senderFromServer?: string;
}) {
  const [form, setForm] = useState({
    ...initial,
    orderLimit: String(initial.orderLimit),
    vatPercent: String(initial.vatPercent),
    maxChases: String(initial.maxChases),
  });
  const [saved, setSaved] = useState(form);
  const [notice, setNotice] = useState<{ ok: boolean; text: string }>();
  const [pending, start] = useTransition();
  const set = (key: keyof typeof form) => (value: string) => setForm((f) => ({ ...f, [key]: value }));

  // Arriving from a "Can't send yet" link: put the cursor in the exact field to fix.
  useEffect(() => {
    const target = { "#company-address": "company-address-input", "#sending-identity": "sending-identity-input" }[window.location.hash];
    if (target) document.getElementById(target)?.focus();
  }, []);

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        setNotice(undefined);
        start(async () => {
          const res = await updateBusinessProfile({
            ...form,
            orderLimit: Number(form.orderLimit),
            vatPercent: Number(form.vatPercent),
            maxChases: Number(form.maxChases),
          });
          if (res.ok) setSaved(form);
          setNotice(res.ok ? { ok: true, text: "Saved." } : { ok: false, text: res.error ?? "Couldn't save." });
        });
      }}
      className="flex flex-col gap-5 rounded-xl border border-border-button-default bg-background-primary-default p-5 shadow-card"
    >
      {/* First, what every PO needs: where to deliver and who it comes from. POs can't send without them. */}
      <Group id="company-address" title="Company address" description="Printed on every purchase order. POs can't be sent until it's filled in.">
        <div className="grid gap-4 md:grid-cols-2">
          <Input name="name" autoComplete="organization" label="Business name" value={form.name} onChange={set("name")} isRequired />
          <div className="md:col-span-2">
            <Input
              id="company-address-input"
              name="deliveryAddress"
              autoComplete="street-address"
              label="Delivery address"
              value={form.deliveryAddress}
              onChange={set("deliveryAddress")}
              hint={placeholderHint(form.deliveryAddress) ?? "Used when a request doesn't say where."}
              isRequired
            />
          </div>
        </div>
      </Group>

      <Group id="sending-identity" title="Sending identity" description="Who suppliers see quote requests and POs come from.">
        <div className="grid gap-4 md:grid-cols-2">
          {senderFromServer ? (
            <div className="flex flex-col gap-1.5">
              <span className="text-body-2-medium text-text-primary">Zeke&apos;s email (sender)</span>
              <bdi dir="ltr" className="rounded-lg border border-border-button-default bg-background-secondary-default px-3 py-2 font-mono text-body-2-regular text-text-primary">
                {senderFromServer}
              </bdi>
              <span className="text-caption-1-regular text-text-tertiary">Set on the server; this is the address suppliers see.</span>
            </div>
          ) : (
            <Input
              id="sending-identity-input"
              name="zekeEmail"
              autoComplete="off"
              spellCheck="false"
              label="Zeke's email (sender)"
              type="email"
              value={form.zekeEmail}
              onChange={set("zekeEmail")}
              hint={placeholderHint(form.zekeEmail)}
              isRequired
            />
          )}
          <Input name="zekeWhatsapp" type="tel" inputMode="tel" autoComplete="off" label="Zeke's WhatsApp number" value={form.zekeWhatsapp} onChange={set("zekeWhatsapp")} hint={placeholderHint(form.zekeWhatsapp)} />
        </div>
      </Group>

      <Group id="spending" title="Spending rules">
        <div className="grid gap-4 md:grid-cols-2">
          <Input label={`Spend cap per order (${currency}, incl. VAT)`} type="number" inputMode="decimal" value={form.orderLimit} onChange={set("orderLimit")} isRequired />
          <Input label="VAT (%)" type="number" inputMode="decimal" value={form.vatPercent} onChange={set("vatPercent")} isRequired />
          <Input label="Reminders per supplier" type="number" inputMode="numeric" value={form.maxChases} onChange={set("maxChases")} hint="How many times Zeke may chase one supplier for a quote." isRequired />
        </div>
      </Group>
      <UnsavedChangesGuard dirty={JSON.stringify(form) !== JSON.stringify(saved)} />
      <div className="flex items-center gap-3 border-t border-separator-border pt-4">
        <Button type="submit" size="small" disabled={pending}>
          {pending ? "Saving…" : "Save profile"}
        </Button>
        {notice ? (
          <span role={notice.ok ? "status" : "alert"} className={notice.ok ? "text-body-2-regular text-state-success-text" : "text-body-2-regular text-text-error-primary"}>
            {notice.text}
          </span>
        ) : null}
      </div>
    </form>
  );
}

function placeholderHint(value: string) {
  const hits = findPlaceholders(value);
  if (hits.length) return `Still a placeholder: ${hits.join(", ")}. Replace it with the real one.`;
  if (/\[|\]|yourco/i.test(value)) return `Still a placeholder: ${value}. Replace it with the real one.`;
  return undefined;
}

function Group({ id, title, description, children }: { id: string; title: string; description?: string; children: ReactNode }) {
  return (
    <fieldset id={id} className="flex scroll-mt-6 flex-col gap-3 rounded-lg border-separator-border target:ring-2 target:ring-accent-300 target:ring-offset-4 target:ring-offset-background-primary-default [&+&]:border-t [&+&]:pt-5">
      <legend className="sr-only">{title}</legend>
      <div className="flex flex-col gap-0.5">
        <span aria-hidden className="text-body-semibold text-text-primary">{title}</span>
        {description ? <span className="text-caption-1-regular text-text-secondary">{description}</span> : null}
      </div>
      {children}
    </fieldset>
  );
}
