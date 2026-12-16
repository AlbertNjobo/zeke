"use client";

import {
  RiArrowRightUpLine,
  RiCheckboxCircleFill,
  RiCloseCircleLine,
  RiGlobalLine,
  RiMapPin2Line,
  RiSearchLine,
  RiStarFill,
} from "@remixicon/react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/base/buttons/button";
import { ZekeThinkingOrb } from "@/components/zeke/libraries-fx";
import { EASE_OUT, INSTANT } from "@/components/zeke/motion-primitives";
import type { DiscoveryView } from "@/lib/zeke/purchase-view";
import type { DiscoveryEvent } from "@zeke/types";
import { cx } from "@/utils/cx";

function domainOf(url?: string) {
  try {
    return url ? new URL(url).hostname.replace(/^www\./, "") : undefined;
  } catch {
    return undefined;
  }
}

/** A web address from the search, as a link only when it's https. */
function safeHref(url?: string) {
  try {
    return url && new URL(url).protocol === "https:" ? url : undefined;
  } catch {
    return undefined;
  }
}

/**
 * A business's picture from its own website, or its initials when there isn't one (or it fails to
 * load). The picture is third-party, so it loads without a referrer and never blocks the row.
 */
export function SupplierAvatar({ name, initials, imageUrl, size = "md" }: { name: string; initials?: string; imageUrl?: string; size?: "sm" | "md" }) {
  const ref = useRef<HTMLImageElement>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    const img = ref.current;
    if (img && img.complete && img.naturalWidth === 0) setFailed(true);
  }, [imageUrl]);
  const letters = (initials ?? name.split(/\s+/).slice(0, 2).map((w) => w[0] ?? "").join("")).toUpperCase().slice(0, 2);
  const box = size === "sm" ? "size-6 text-caption-2-semibold" : "size-8 text-caption-1-semibold";
  const src = safeHref(imageUrl);
  return (
    <span className={cx("relative inline-flex shrink-0 items-center justify-center overflow-hidden rounded-md border border-separator-border bg-background-secondary-default text-text-secondary", box)} aria-hidden>
      {src && !failed ? (
        // eslint-disable-next-line @next/next/no-img-element -- third-party pictures from the search, any host
        <img ref={ref} src={src} alt="" loading="lazy" referrerPolicy="no-referrer" onError={() => setFailed(true)} className="size-full object-cover" />
      ) : (
        letters
      )}
    </span>
  );
}

export function Rating({ value }: { value: number }) {
  return (
    <span className="inline-flex items-center gap-0.5 tabular-nums" aria-label={`Rated ${value.toFixed(1)}`}>
      <RiStarFill className="size-3 text-accent-500" aria-hidden />
      {value.toFixed(1)}
    </span>
  );
}

function tally(events: DiscoveryEvent[]) {
  const searches = events.filter((e) => e.kind === "search").length;
  const found = new Set(events.filter((e) => e.kind === "found").map((e) => e.text.toLowerCase())).size;
  const checked = new Set(events.filter((e) => e.kind === "checked").map((e) => e.text.toLowerCase())).size;
  const picked = events.filter((e) => e.kind === "picked").length;
  return { searches, found, checked, picked };
}

function plural(n: number, one: string, many = `${one}s`) {
  return `${n} ${n === 1 ? one : many}`;
}

/**
 * Zeke's supplier search as it happens: the searches it runs, the businesses that turn up, the
 * websites it reads, and who made the shortlist or was left out and why. Every row comes from a
 * real search result logged by code, so pictures and links are the web's own, never the model's.
 */
export function SupplierHunt({ discovery, compact = false, className }: { discovery: DiscoveryView; compact?: boolean; className?: string }) {
  const reduced = useReducedMotion();
  const running = discovery.status === "running";
  const events = discovery.events;
  const t = tally(events);
  // In chat a finished search folds to one line; on the purchase page it stays open.
  const [open, setOpen] = useState(!compact);
  const showFeed = running || open;
  const limit = compact ? 5 : 8;
  const [showAll, setShowAll] = useState(false);
  const shown = showAll ? events : events.slice(-limit);
  const hidden = events.length - shown.length;

  const title = running
    ? "Finding suppliers"
    : discovery.status === "done"
      ? t.picked || discovery.added
        ? `Found ${plural(t.picked || discovery.added, "new supplier")}`
        : "No good new suppliers found"
      : discovery.status === "stopped"
        ? "Search stopped"
        : "Search didn't finish";
  const counts = [
    t.searches ? plural(t.searches, "search", "searches") : null,
    t.found ? `${t.found} found` : null,
    t.checked ? plural(t.checked, "website") + " read" : null,
  ].filter(Boolean);

  return (
    <section aria-label="Supplier search" aria-live={running ? "polite" : undefined} className={cx("flex flex-col rounded-lg border border-border-button-default", className)}>
      <div className="flex items-center gap-2.5 px-3 py-2.5">
        {running ? (
          <ZekeThinkingOrb state="searching" size={20} />
        ) : (
          <RiCheckboxCircleFill className={cx("size-4.5 shrink-0", discovery.status === "done" ? "text-state-success-text" : "text-foreground-icon-tertiary")} aria-hidden />
        )}
        <div className="flex min-w-0 flex-1 flex-col">
          <span className="text-body-2-semibold text-text-primary">{title}</span>
          <span className="truncate text-caption-1-regular text-text-tertiary">
            {counts.length ? counts.join(" · ") : running ? "Starting the search…" : "Nothing was logged"}
          </span>
        </div>
        {!running && events.length ? (
          <Button size="xs" variant="ghost" onClick={() => setOpen((v) => !v)} aria-expanded={open}>
            {open ? "Hide steps" : "Show steps"}
          </Button>
        ) : null}
      </div>

      {showFeed && events.length ? (
        <ol className="flex flex-col gap-0.5 border-t border-separator-border px-2 py-2" aria-label="Search steps">
          {hidden > 0 ? (
            <li className="px-1.5 pb-1">
              <button
                type="button"
                onClick={() => setShowAll(true)}
                className="rounded-md text-caption-1-medium text-accent-700 outline-none hover:underline focus-visible:ring-2 focus-visible:ring-border-focus-ring"
              >
                {plural(hidden, "earlier step")}
              </button>
            </li>
          ) : null}
          <AnimatePresence initial={false}>
            {shown.map((e, i) => (
              <motion.li
                key={`${e.at}-${e.kind}-${e.text}-${i + hidden}`}
                layout={reduced ? false : "position"}
                initial={reduced ? false : { opacity: 0, y: 4 }}
                animate={{ opacity: 1, y: 0 }}
                transition={reduced ? INSTANT : { duration: 0.2, ease: EASE_OUT }}
              >
                <HuntStep event={e} />
              </motion.li>
            ))}
          </AnimatePresence>
          {running ? (
            <li className="flex items-center gap-2.5 px-1.5 py-1 text-caption-1-regular text-text-tertiary">
              <span className="flex size-6 items-center justify-center" aria-hidden>
                <span className="size-1.5 animate-pulse rounded-full bg-accent-500 motion-reduce:animate-none" />
              </span>
              Still looking…
            </li>
          ) : null}
        </ol>
      ) : null}
    </section>
  );
}

function HuntStep({ event: e }: { event: DiscoveryEvent }) {
  const site = domainOf(e.website);
  const link = safeHref(e.website) ?? safeHref(e.mapsUrl);
  const row = "flex items-center gap-2.5 rounded-md px-1.5 py-1";

  if (e.kind === "search") {
    const Icon = e.source === "places" ? RiMapPin2Line : RiSearchLine;
    return (
      <div className={row}>
        <span className="flex size-6 shrink-0 items-center justify-center" aria-hidden>
          <Icon className="size-4 text-foreground-icon-tertiary" />
        </span>
        <span className="min-w-0 flex-1 truncate text-caption-1-regular text-text-secondary">
          {e.source === "places" ? "Searched maps for " : "Searched the web for "}
          <span className="text-text-primary">“{e.text}”</span>
        </span>
        {typeof e.count === "number" ? (
          <span className="shrink-0 text-caption-1-regular tabular-nums text-text-tertiary">
            {plural(e.count, e.source === "places" ? "place" : "page")}
          </span>
        ) : null}
      </div>
    );
  }

  if (e.kind === "picked" || e.kind === "passed") {
    const picked = e.kind === "picked";
    return (
      <div className={cx(row, "items-start")}>
        <span className="flex size-6 shrink-0 items-center justify-center pt-0.5" aria-hidden>
          {picked ? <RiCheckboxCircleFill className="size-4 text-state-success-text" /> : <RiCloseCircleLine className="size-4 text-foreground-icon-quaternary" />}
        </span>
        <span className="flex min-w-0 flex-1 flex-col">
          <span className={cx("text-caption-1-medium", picked ? "text-text-primary" : "text-text-tertiary")}>
            {e.text} · {picked ? "added to the shortlist" : "left out"}
          </span>
          {e.note ? <span className="text-caption-1-regular text-text-tertiary">{e.note}</span> : null}
        </span>
      </div>
    );
  }

  // found / checked: a business, with its picture and what Zeke learned.
  const meta = [
    e.kind === "checked" ? (e.note ?? (site ? `Read ${site}` : undefined)) : e.area,
    e.kind === "found" && !e.area && site ? site : undefined,
  ].filter(Boolean);
  return (
    <div className={row}>
      {e.kind === "checked" ? (
        e.imageUrl ? (
          <SupplierAvatar name={e.text} imageUrl={e.imageUrl} size="sm" />
        ) : (
          <span className="flex size-6 shrink-0 items-center justify-center" aria-hidden>
            <RiGlobalLine className="size-4 text-foreground-icon-tertiary" />
          </span>
        )
      ) : (
        <SupplierAvatar name={e.text} size="sm" />
      )}
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="truncate text-caption-1-medium text-text-primary">{e.text}</span>
        {meta.length || typeof e.rating === "number" ? (
          <span className="flex min-w-0 items-center gap-1.5 text-caption-1-regular text-text-tertiary">
            {typeof e.rating === "number" ? <Rating value={e.rating} /> : null}
            {meta.length ? <span className="truncate">{meta.join(" · ")}</span> : null}
          </span>
        ) : null}
      </span>
      {link ? (
        <a
          href={link}
          target="_blank"
          rel="noopener noreferrer nofollow"
          aria-label={`Open ${e.text}'s ${safeHref(e.website) ? "website" : "map listing"}`}
          className="shrink-0 rounded-md p-1 text-foreground-icon-tertiary outline-none hover:text-text-primary focus-visible:ring-2 focus-visible:ring-border-focus-ring"
        >
          <RiArrowRightUpLine className="size-3.5" aria-hidden />
        </a>
      ) : null}
    </div>
  );
}
