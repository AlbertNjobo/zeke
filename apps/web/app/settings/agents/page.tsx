import type { Metadata } from "next";
import {
  RiFileSearchLine,
  RiInboxLine,
  RiScalesLine,
  RiSearchLine,
  RiStackLine,
  RiTodoLine,
  type RemixiconComponentType,
} from "@remixicon/react";
import { AGENTS, agentSettings, agentStats, type AgentId } from "@zeke/agents";
import { AgentSwitch } from "@/components/zeke/agent-switch";
import { getState } from "@/lib/zeke/server";
import { longTime } from "@/lib/zeke/views";
import { cx } from "@/utils/cx";

export const metadata: Metadata = { title: "Agents" };

const ICON: Record<AgentId, RemixiconComponentType> = {
  intake: RiTodoLine,
  sourcing: RiSearchLine,
  outreach: RiInboxLine,
  quotes: RiFileSearchLine,
  award: RiScalesLine,
  stock: RiStackLine,
};

/** Colour per agent from the chart tokens, so each specialist is recognisable at a glance. */
const TINT: Record<AgentId, string> = {
  intake: "text-chart-4",
  sourcing: "text-chart-1",
  outreach: "text-chart-5",
  quotes: "text-chart-3",
  award: "text-chart-2",
  stock: "text-accent-500",
};

/**
 * Omnea's agent library, for Zeke: the specialists behind Zeke, what each does by itself and what it
 * always asks first, how often it ran and how often you corrected it, and the switches that are yours.
 */
export default async function AgentsSettingsPage() {
  const state = await getState();
  const settings = agentSettings(state.company);
  return (
    <section className="flex flex-col gap-4">
      <div className="flex flex-col gap-1">
        <h2 className="text-headline-semibold text-text-primary">Agents</h2>
        <p className="text-body-2-regular text-text-secondary">
          Zeke is a team of specialists. Each one says what it does on its own and what it always asks you first. Quote requests and purchase orders never go out without your approval.
        </p>
      </div>
      <ul className="grid gap-4 @3xl:grid-cols-2">
        {AGENTS.map((a) => {
          const Icon = ICON[a.id];
          const stats = agentStats(state, a);
          return (
            <li key={a.id} className="flex flex-col overflow-hidden rounded-xl border border-border-button-default bg-background-primary-default shadow-card">
              <div className="flex flex-col gap-3 p-4">
                <div className="flex items-start gap-3">
                  <span className="flex size-10 shrink-0 items-center justify-center rounded-lg border border-border-button-default bg-background-secondary-default" aria-hidden>
                    <Icon className={cx("size-5", TINT[a.id])} />
                  </span>
                  <div className="flex min-w-0 flex-col">
                    <h3 className="text-body-semibold text-text-primary">{a.name} agent</h3>
                    <p className="text-body-2-regular text-text-secondary">{a.job}</p>
                  </div>
                </div>
                <div className="grid gap-3 @lg:grid-cols-2">
                  <div className="flex flex-col gap-1">
                    <span className="text-caption-1-medium text-text-tertiary">Does on its own</span>
                    <ul className="flex flex-col gap-0.5 text-body-2-regular text-text-primary">
                      {a.alone.map((x) => (
                        <li key={x}>{x}</li>
                      ))}
                    </ul>
                  </div>
                  <div className="flex flex-col gap-1">
                    <span className="text-caption-1-medium text-text-tertiary">Always asks you</span>
                    <ul className="flex flex-col gap-0.5 text-body-2-regular text-text-primary">
                      {a.asksFirst.map((x) => (
                        <li key={x}>{x}</li>
                      ))}
                    </ul>
                  </div>
                </div>
                {a.setting ? (
                  <div className="flex flex-col gap-1 rounded-lg border border-border-button-default px-3 py-2.5">
                    <AgentSwitch settingKey={a.setting.key} label={a.setting.label} initial={settings[a.setting.key]} />
                    <span className="text-caption-1-regular text-text-secondary">{a.setting.detail}</span>
                  </div>
                ) : null}
              </div>
              <div className="mt-auto flex flex-wrap gap-x-4 gap-y-1 border-t border-separator-border px-4 py-2.5 text-caption-1-regular text-text-secondary">
                <span>
                  <span className="tabular-nums text-text-primary">{stats.runs}</span> run{stats.runs === 1 ? "" : "s"}
                </span>
                <span>Last run {stats.lastRunAt ? longTime(stats.lastRunAt) : "not yet"}</span>
                <span>
                  <span className="tabular-nums text-text-primary">{stats.corrections}</span> correction{stats.corrections === 1 ? "" : "s"} by you
                </span>
              </div>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
