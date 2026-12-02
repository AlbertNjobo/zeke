import { RiArrowDownLine, RiArrowLeftLine } from "@remixicon/react";
import Link from "next/link";
import type { ReactNode } from "react";
import { ZekeFace } from "@/components/zeke/zeke-face";
import { AskZekeButton } from "@/components/zeke/zeke-panel";
import type { ZekeMood as ZekeState } from "@/lib/zeke/views";
import { cx } from "@/utils/cx";

export function ConversationHeader({ title, aside }: { title: string; aside?: ReactNode }) {
  return (
    <header className="flex flex-wrap items-center gap-2.5 px-5 py-4 md:px-7">
      <nav aria-label="Breadcrumb" className="flex min-w-0 items-center gap-2.5">
        <Link href="/conversations" className="text-body-medium text-text-secondary hover:text-text-primary">
          Conversations
        </Link>
        <span className="text-text-tertiary" aria-hidden>
          /
        </span>
        <h1 className="truncate text-headline-medium">{title}</h1>
      </nav>
      {aside ? <div className="ms-auto">{aside}</div> : null}
    </header>
  );
}

export function ConversationColumn({ children }: { children: ReactNode }) {
  return <div className="mx-auto flex w-full max-w-185 flex-1 flex-col gap-4.5 px-5 pb-8 pt-1.5 md:px-6">{children}</div>;
}

/** A thin centred line for things that happened, not things said. */
export function EventLine({ children }: { children: ReactNode }) {
  return (
    <div className="flex items-center gap-3.5 text-body-2-regular text-text-tertiary">
      <span className="h-px flex-1 bg-separator-border" aria-hidden />
      <span className="text-center">{children}</span>
      <span className="h-px flex-1 bg-separator-border" aria-hidden />
    </div>
  );
}

export function ZekeSays({ state = "idle", children }: { state?: ZekeState; children: ReactNode }) {
  return (
    <div className="flex gap-3">
      <ZekeFace state={state} size={26} decorative className="mt-0.5" />
      <div className="flex min-w-0 flex-1 flex-col gap-3 text-headline-regular">{children}</div>
    </div>
  );
}

export function YouSaid({ children }: { children: ReactNode }) {
  return (
    <p className="max-w-[80%] self-end rounded-[20px] rounded-ee-md bg-text-primary px-4 py-3 text-body-medium text-text-white">{children}</p>
  );
}

/** Indented under Zeke's face, for cards that belong to Zeke's last message. */
export function Indented({ children, className, id }: { children: ReactNode; className?: string; id?: string }) {
  return (
    <div id={id} className={cx("ms-9.5 scroll-mt-6", className)}>
      {children}
    </div>
  );
}

export interface LetteredOption {
  label: string;
  detail?: string;
  onPick: () => void;
}

/**
 * Lettered choices for questions Zeke asks. Spending money never goes through these:
 * a PO is approved from inside its own preview.
 */
export function LetteredOptions({ question, options }: { question: string; options: LetteredOption[] }) {
  return (
    <fieldset className="flex flex-col gap-3 rounded-xl border border-border-button-default bg-background-primary-default shadow-card p-4">
      <legend className="sr-only">{question}</legend>
      <p className="text-headline-medium" aria-hidden>
        {question}
      </p>
      <div className="flex flex-col overflow-hidden rounded-xl border border-separator-border">
        {options.map((option, i) => (
          <button
            key={option.label}
            type="button"
            onClick={option.onPick}
            className={cx(
              "flex items-center gap-3.5 px-3.5 py-3 text-start outline-none hover:bg-background-primary-hover focus-visible:bg-accent-50",
              i > 0 && "border-t border-separator-border",
            )}
          >
            <span className="w-3.5 font-mono text-body-medium text-accent-700">{String.fromCharCode(65 + i)}</span>
            <span className="flex flex-col gap-0.5">
              <span className="text-headline-regular">{option.label}</span>
              {option.detail ? <span className="text-body-2-regular text-text-secondary">{option.detail}</span> : null}
            </span>
          </button>
        ))}
      </div>
    </fieldset>
  );
}

/**
 * A purchase page's header, after Omnea and Tonkean: back to the list, the title with its ID, one
 * status chip and the due date. The page reads as a record, not a chat log.
 */
export function RecordHeader({
  backHref,
  backLabel,
  title,
  id,
  status,
  due,
  aside,
}: {
  backHref: string;
  backLabel: string;
  title: string;
  id?: string;
  status: { label: string; tone: "attention" | "error" | "success" | "neutral" };
  due?: string;
  aside?: ReactNode;
}) {
  return (
    <header className="flex flex-col gap-2 px-5 pt-4 pb-3 md:px-7">
      <Link
        href={backHref}
        className="inline-flex w-fit items-center gap-1 rounded-md text-body-2-medium text-text-secondary outline-none hover:text-text-primary focus-visible:ring-2 focus-visible:ring-border-focus-ring"
      >
        <RiArrowLeftLine className="size-4 rtl:-scale-x-100" aria-hidden />
        {backLabel}
      </Link>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
        <h1 className="min-w-0 text-title-2-semibold tracking-tight text-text-primary">
          <bdi dir="auto">{title}</bdi>
        </h1>
        {id ? <span className="font-mono text-caption-1-medium text-text-tertiary">{id}</span> : null}
        <span
          className={cx(
            "rounded-md px-2.5 py-1 text-caption-1-medium",
            status.tone === "attention" && "bg-accent-50 text-accent-700",
            status.tone === "error" && "border border-border-error-default text-text-error-primary",
            status.tone === "success" && "bg-state-success-base text-state-success-text",
            status.tone === "neutral" && "bg-background-secondary-default text-text-secondary",
          )}
        >
          {status.label}
        </span>
        {due ? <span className="text-body-2-regular text-text-secondary">Due {due}</span> : null}
        <div className="ms-auto flex items-center gap-2">
          {aside}
          <AskZekeButton />
        </div>
      </div>
    </header>
  );
}

/** One line at the top saying the single thing waiting on the buyer, linking to where to do it. */
export function ActionBanner({ text, href }: { text: string; href: string }) {
  return (
    <a
      href={href}
      className="flex items-center gap-2.5 rounded-lg border border-accent-300 bg-background-primary-default px-4 py-3 text-body-2-regular text-text-primary shadow-card outline-none hover:border-accent-400 focus-visible:ring-2 focus-visible:ring-border-focus-ring"
    >
      <span className="size-2 shrink-0 rounded-full bg-accent-500" aria-hidden />
      <span className="min-w-0 flex-1">
        <b className="font-semibold text-accent-700">Action needed:</b> {text}
      </span>
      <RiArrowDownLine className="size-4 shrink-0 text-accent-700" aria-hidden />
    </a>
  );
}

/** A labelled fact in the record's side column. */
export function Fact({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-0.5">
      <dt className="text-caption-1-regular text-text-tertiary">{label}</dt>
      <dd className="text-body-2-medium text-text-primary">{children}</dd>
    </div>
  );
}
