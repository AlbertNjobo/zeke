"use client";

import { RiAddLine, RiCloseLine, RiMailSendLine } from "@remixicon/react";
import { useState, useTransition } from "react";
import { sendTestEmail, updateEmailSettings } from "@/app/actions";
import { Button } from "@/components/base/buttons/button";
import { Input } from "@/components/base/input/input";
import { Radio, RadioGroup } from "@/components/base/radio/radio";

type Mode = "owner-only" | "everyone";

/**
 * The owner's own addresses get real email; every other supplier address is simulated unless the owner
 * deliberately switches to "everyone". Testing never reaches a real business by accident.
 */
export function EmailSettings({
  initialEmails,
  envEmails,
  initialMode,
  emailLive,
}: {
  initialEmails: string[];
  envEmails: string[];
  initialMode: Mode;
  emailLive: boolean;
}) {
  const [emails, setEmails] = useState(initialEmails);
  const [draft, setDraft] = useState("");
  const [mode, setMode] = useState<Mode>(initialMode);
  const [notice, setNotice] = useState<{ ok: boolean; text: string }>();
  const [pending, start] = useTransition();

  const save = (next: string[], nextMode: Mode) =>
    start(async () => {
      const res = await updateEmailSettings({ ownerEmails: next, emailMode: nextMode });
      setNotice(res.ok ? { ok: true, text: "Saved." } : { ok: false, text: res.error ?? "Couldn't save." });
    });

  const add = () => {
    const value = draft.trim().toLowerCase();
    if (!value) return;
    const next = [...new Set([...emails, value])];
    setEmails(next);
    setDraft("");
    save(next, mode);
  };

  const test = (to: string) =>
    start(async () => {
      setNotice(undefined);
      const res = await sendTestEmail(to);
      setNotice(
        !res.ok
          ? { ok: false, text: res.error ?? "The test didn't send." }
          : res.simulated
            ? { ok: false, text: `Simulated, not sent: ${res.reason ?? "email is off"}.` }
            : { ok: true, text: `Sent to ${to}. Check the inbox (and spam) in a minute.` },
      );
    });

  return (
    <section id="test-allowlist" className="flex scroll-mt-6 flex-col gap-4">
      <div className="flex flex-col gap-1">
        <h2 className="text-headline-semibold text-text-primary">Test addresses</h2>
        <p className="text-body-2-regular text-text-secondary">
          Your own inboxes and any test supplier contacts you control, such as your own Gmail on a demo supplier. In test mode only these get real email; every other supplier is simulated and labelled.
        </p>
      </div>
      <div className="flex flex-col gap-3 rounded-xl border border-border-button-default bg-background-primary-default p-4 shadow-card">
        <ul className="flex flex-col divide-y divide-separator-border">
          {[...emails, ...envEmails.filter((e) => !emails.includes(e))].map((email) => {
            const fromEnv = !emails.includes(email);
            return (
              <li key={email} className="flex items-center gap-2 py-2 first:pt-0">
                <bdi dir="ltr" className="min-w-0 flex-1 truncate font-mono text-body-2-regular text-text-primary">
                  {email}
                </bdi>
                {fromEnv ? <span className="text-caption-1-regular text-text-tertiary">from server settings</span> : null}
                <Button size="small" variant="secondary" leadingIcon={RiMailSendLine} disabled={pending || !emailLive} onClick={() => test(email)}>
                  Send test
                </Button>
                {fromEnv ? null : (
                  <Button
                    size="small"
                    variant="ghost"
                    iconOnly
                    leadingIcon={RiCloseLine}
                    aria-label={`Remove ${email}`}
                    disabled={pending}
                    onClick={() => {
                      const next = emails.filter((e) => e !== email);
                      setEmails(next);
                      save(next, mode);
                    }}
                  />
                )}
              </li>
            );
          })}
          {emails.length + envEmails.length === 0 ? <li className="py-2 text-body-2-regular text-text-secondary">Nothing allowlisted yet. Add your own address below.</li> : null}
        </ul>
        <form
          className="flex items-end gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            add();
          }}
        >
          <div className="flex-1">
            <Input name="email" autoComplete="email" spellCheck="false" label="Add an address" type="email" placeholder="you@yourcompany.com…" value={draft} onChange={setDraft} />
          </div>
          <Button type="submit" size="small" variant="secondary" leadingIcon={RiAddLine} disabled={pending || !draft.trim()}>
            Add
          </Button>
        </form>
        {!emailLive ? <p className="text-caption-1-regular text-text-error-primary">Email is switched off on this server, so tests are simulated.</p> : null}
      </div>

      <RadioGroup
        aria-label="Who gets real email"
        value={mode}
        onChange={(value) => {
          const next = value as Mode;
          setMode(next);
          save(emails, next);
        }}
        className="flex flex-col gap-2"
      >
        <span className="pb-1 text-body-2-medium text-text-primary">Who gets real email</span>
        <Radio value="owner-only" size="sm">
          <span className="flex flex-col">
            <span>Only allowlisted addresses (test mode)</span>
            <span className="text-caption-1-regular text-text-secondary">Recommended while testing. Every other supplier is simulated and labelled.</span>
          </span>
        </Radio>
        <Radio value="everyone" size="sm">
          <span className="flex flex-col">
            <span>Every supplier</span>
            <span className="text-caption-1-regular text-text-secondary">Real quote requests and POs go to real businesses after you approve them.</span>
          </span>
        </Radio>
      </RadioGroup>
      {notice ? (
        <p role={notice.ok ? "status" : "alert"} className={notice.ok ? "text-body-2-regular text-state-success-text" : "text-body-2-regular text-text-error-primary"}>
          {notice.text}
        </p>
      ) : null}
    </section>
  );
}
