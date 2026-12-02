"use client";

import { useState, useTransition } from "react";
import { updateBusinessProfile, type BusinessProfileInput } from "@/app/actions";
import { Button } from "@/components/base/buttons/button";
import { Input } from "@/components/base/input/input";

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
  const [notice, setNotice] = useState<{ ok: boolean; text: string }>();
  const [pending, start] = useTransition();
  const set = (key: keyof typeof form) => (value: string) => setForm((f) => ({ ...f, [key]: value }));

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
          setNotice(res.ok ? { ok: true, text: "Saved." } : { ok: false, text: res.error ?? "Couldn't save." });
        });
      }}
      className="flex flex-col gap-5 rounded-xl border border-border-button-default bg-background-primary-default p-5 shadow-card"
    >
      <div className="grid gap-4 md:grid-cols-2">
        <Input label="Business name" value={form.name} onChange={set("name")} isRequired />
        {senderFromServer ? (
          <div className="flex flex-col gap-1.5">
            <span className="text-body-2-medium text-text-primary">Zeke&apos;s email (sender)</span>
            <bdi dir="ltr" className="rounded-lg border border-border-button-default bg-background-secondary-default px-3 py-2 font-mono text-body-2-regular text-text-primary">
              {senderFromServer}
            </bdi>
            <span className="text-caption-1-regular text-text-tertiary">Set on the server; this is the address suppliers see.</span>
          </div>
        ) : (
          <Input label="Zeke's email (sender)" type="email" value={form.zekeEmail} onChange={set("zekeEmail")} isRequired />
        )}
        <div className="md:col-span-2">
          <Input label="Delivery address" value={form.deliveryAddress} onChange={set("deliveryAddress")} hint="Printed on purchase orders; used when a request doesn't say where." isRequired />
        </div>
        <Input label="Zeke's WhatsApp number" value={form.zekeWhatsapp} onChange={set("zekeWhatsapp")} />
        <Input label={`Spend cap per order (${currency}, incl. VAT)`} type="number" inputMode="decimal" value={form.orderLimit} onChange={set("orderLimit")} isRequired />
        <Input label="VAT (%)" type="number" inputMode="decimal" value={form.vatPercent} onChange={set("vatPercent")} isRequired />
        <Input label="Reminders per supplier" type="number" inputMode="numeric" value={form.maxChases} onChange={set("maxChases")} hint="How many times Zeke may chase one supplier for a quote." isRequired />
      </div>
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
