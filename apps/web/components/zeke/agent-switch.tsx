"use client";

import { useState, useTransition } from "react";
import { updateAgentSettings } from "@/app/actions";
import { Switch } from "@/components/base/switch/switch";

/** One on/off control for an agent, saved immediately and written to the audit log. */
export function AgentSwitch({ settingKey, label, initial }: { settingKey: "stockWatch" | "discoverByDefault" | "autoAward"; label: string; initial: boolean }) {
  const [on, setOn] = useState(initial);
  const [error, setError] = useState<string>();
  const [pending, start] = useTransition();
  return (
    <div className="flex flex-col gap-1">
      <Switch
        size="sm"
        isSelected={on}
        isDisabled={pending}
        onChange={(next) => {
          setOn(next);
          setError(undefined);
          start(async () => {
            const res = await updateAgentSettings({ [settingKey]: next });
            if (!res.ok) {
              setOn(!next);
              setError(res.error ?? "Couldn't save.");
            }
          });
        }}
      >
        {label}
      </Switch>
      {error ? <span role="alert" className="text-caption-1-regular text-text-error-primary">{error}</span> : null}
    </div>
  );
}
