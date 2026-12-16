"use client";

import { RiArrowRightUpLine, RiImageLine, RiSearchLine, RiAddLine } from "@remixicon/react";
import { motion, useReducedMotion } from "motion/react";
import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/base/buttons/button";
import { Skeleton, SkeletonText } from "@/components/base/skeleton/skeleton";
import { ZekeThinkingOrb } from "@/components/zeke/libraries-fx";
import { EASE_OUT } from "@/components/zeke/motion-primitives";
import { cx } from "@/utils/cx";

/** The `search_products` tool's output, as the agent returns it. */
interface SearchOutput {
  query?: string;
  configured?: boolean;
  results?: { title?: string; url?: string; domain?: string; snippet?: string }[];
  images?: { title?: string; imageUrl?: string; pageUrl?: string; domain?: string }[];
  note?: string;
}

interface WebSearchCardProps {
  input?: unknown;
  output?: unknown;
  error?: string;
  /** Sends a message to Zeke as the buyer, e.g. "Add example.com as a supplier". */
  onSendText?: (text: string) => void | Promise<void>;
}

const MAX_SOURCES = 5;

/**
 * An img that may fail before React hydrates (its error event fires first), so check on mount too.
 */
function useImageFailed() {
  const ref = useRef<HTMLImageElement>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    const img = ref.current;
    if (img && img.complete && img.naturalWidth === 0) setFailed(true);
  }, []);
  return { ref, failed, onError: () => setFailed(true) };
}

/**
 * Zeke searching the web, live: the query as soon as Zeke starts, then the pages and pictures it
 * found. Everything shown comes from the open web, so it's labelled as such and nothing in it acts
 * on its own: the buttons only ask Zeke, who still needs the buyer's approvals.
 */
export function WebSearchCard({ input, output, error, onSendText }: WebSearchCardProps) {
  const reduceMotion = useReducedMotion();
  const out = (output ?? undefined) as SearchOutput | undefined;
  const query = out?.query ?? (input as { query?: string } | undefined)?.query ?? "";
  const running = output === undefined && !error;
  const results = (out?.results ?? []).filter((r) => r.url && r.domain).slice(0, MAX_SOURCES);
  const images = (out?.images ?? []).filter((i) => i.imageUrl);
  const notConnected = out?.configured === false;

  const counts = running
    ? undefined
    : [results.length ? `${results.length} ${results.length === 1 ? "page" : "pages"}` : null, images.length ? `${images.length} pictures` : null]
        .filter(Boolean)
        .join(" · ");

  return (
    <section
      aria-label={`Web search for ${query}`}
      aria-busy={running}
      className="mt-3 flex flex-col gap-3 rounded-xl border border-border-button-default bg-background-primary-default p-4 shadow-card"
    >
      <header className="flex items-start gap-2.5">
        <span className="mt-0.5 flex size-5 shrink-0 items-center justify-center text-foreground-icon-tertiary">
          {running ? <ZekeThinkingOrb size={20} state="searching" /> : <RiSearchLine className="size-4" aria-hidden />}
        </span>
        <div className="flex min-w-0 flex-1 flex-col">
          <p className="text-caption-1-medium text-text-tertiary">{running ? "Searching the web" : error ? "Search didn't work" : "Searched the web"}</p>
          <p className="truncate text-body-2-medium text-text-primary">{query ? `“${query}”` : "…"}</p>
        </div>
        {counts ? <span className="shrink-0 pt-0.5 text-caption-1-regular text-text-tertiary">{counts}</span> : null}
      </header>

      {running ? (
        <div className="flex flex-col gap-3" aria-hidden>
          <div className="flex gap-2 overflow-hidden">
            {[0, 1, 2, 3, 4].map((i) => (
              <Skeleton key={i} className="aspect-square w-28 shrink-0 rounded-lg sm:w-32" />
            ))}
          </div>
          <SkeletonText lines={3} />
        </div>
      ) : error ? (
        <p className="text-body-2-regular text-text-secondary">Zeke couldn&apos;t reach the web search just now. It will say what it does next.</p>
      ) : notConnected ? (
        <p className="text-body-2-regular text-text-secondary">Picture search isn&apos;t connected on this server yet, so Zeke is using a text search instead.</p>
      ) : (
        <>
          {images.length > 0 ? (
            <ul
              aria-label="Pictures"
              className="-mx-4 flex snap-x snap-mandatory gap-2 overflow-x-auto scroll-px-4 px-4 [scrollbar-width:none] [mask-image:linear-gradient(to_right,black_calc(100%-2rem),transparent)] [&::-webkit-scrollbar]:hidden"
            >
              {images.slice(0, 8).map((img, i) => (
                <motion.li
                  className="w-28 shrink-0 snap-start sm:w-32"
                  key={`${img.imageUrl}-${i}`}
                  initial={reduceMotion ? false : { opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.28, delay: reduceMotion ? 0 : i * 0.04, ease: EASE_OUT }}
                >
                  <SearchImage title={img.title} imageUrl={img.imageUrl!} pageUrl={img.pageUrl} domain={img.domain} />
                </motion.li>
              ))}
            </ul>
          ) : null}

          {results.length > 0 ? (
            <ol className="flex flex-col divide-y divide-separator-border">
              {results.map((r, i) => (
                <motion.li
                  key={`${r.url}-${i}`}
                  className="flex items-start gap-3 py-2.5 first:pt-0 last:pb-0"
                  initial={reduceMotion ? false : { opacity: 0 }}
                  animate={{ opacity: 1 }}
                  transition={{ duration: 0.24, delay: reduceMotion ? 0 : 0.12 + i * 0.05, ease: EASE_OUT }}
                >
                  <SiteIcon domain={r.domain!} />
                  <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                    <a
                      href={r.url}
                      target="_blank"
                      rel="noopener noreferrer nofollow"
                      className="group inline-flex min-w-0 items-center gap-1 rounded-md text-body-2-medium text-text-primary outline-none hover:underline focus-visible:ring-2 focus-visible:ring-border-focus-ring"
                    >
                      <span className="truncate">{r.title ?? r.domain}</span>
                      <RiArrowRightUpLine className="size-3.5 shrink-0 text-foreground-icon-quaternary group-hover:text-foreground-icon-secondary" aria-hidden />
                    </a>
                    <p className="line-clamp-2 text-caption-1-regular text-text-tertiary">
                      <bdi dir="ltr">{r.domain}</bdi>
                      {r.snippet ? ` · ${r.snippet}` : null}
                    </p>
                  </div>
                  {onSendText ? (
                    <Button
                      size="xs"
                      variant="ghost"
                      leadingIcon={RiAddLine}
                      className="shrink-0"
                      onClick={() => onSendText(`Add ${r.domain} as a supplier. Their page: ${r.url}`)}
                    >
                      Add supplier
                    </Button>
                  ) : null}
                </motion.li>
              ))}
            </ol>
          ) : null}

          {results.length === 0 && images.length === 0 ? (
            <p className="text-body-2-regular text-text-secondary">Nothing useful came back for this search.</p>
          ) : (
            <footer className="flex flex-wrap items-center justify-between gap-2 border-t border-separator-border pt-3">
              <span className="text-caption-1-regular text-text-tertiary">From the open web. Check details with the supplier before you buy.</span>
              {onSendText && query ? (
                <Button size="small" variant="secondary" onClick={() => onSendText(`Start a purchase request for ${query}`)}>
                  Start a request
                </Button>
              ) : null}
            </footer>
          )}
        </>
      )}
    </section>
  );
}

function SearchImage({ title, imageUrl, pageUrl, domain }: { title?: string; imageUrl: string; pageUrl?: string; domain?: string }) {
  const { ref, failed, onError } = useImageFailed();
  const label = title ?? (domain ? `Picture from ${domain}` : "Product picture");
  const body = (
    <figure className="flex flex-col gap-1">
      <div className="relative aspect-square overflow-hidden rounded-lg border border-separator-border bg-background-secondary-default">
        {failed ? (
          <span className="flex size-full items-center justify-center text-foreground-icon-quaternary">
            <RiImageLine className="size-5" aria-hidden />
          </span>
        ) : (
          // Pictures come from many sites, so a plain img: next/image would need every host allow-listed.
          // eslint-disable-next-line @next/next/no-img-element
          <img
            ref={ref}
            src={imageUrl}
            alt={label}
            loading="lazy"
            referrerPolicy="no-referrer"
            onError={onError}
            className="size-full object-cover transition-transform duration-200 ease-out group-hover:scale-[1.03] motion-reduce:transition-none"
          />
        )}
      </div>
      {domain ? (
        <figcaption className="truncate text-caption-2-regular text-text-tertiary">
          <bdi dir="ltr">{domain}</bdi>
        </figcaption>
      ) : null}
    </figure>
  );
  return pageUrl ? (
    <a href={pageUrl} target="_blank" rel="noopener noreferrer nofollow" title={label} className="group block rounded-lg outline-none focus-visible:ring-2 focus-visible:ring-border-focus-ring">
      {body}
    </a>
  ) : (
    body
  );
}

/** The site's own favicon, or its first letter when it has none. Loaded from the site itself only. */
function SiteIcon({ domain }: { domain: string }) {
  const { ref, failed, onError } = useImageFailed();
  return (
    <span className={cx("mt-0.5 flex size-5 shrink-0 items-center justify-center overflow-hidden rounded-md bg-background-tertiary-default", "text-caption-2-semibold text-text-secondary")}>
      {failed ? (
        domain.charAt(0).toUpperCase()
      ) : (
        // eslint-disable-next-line @next/next/no-img-element
        <img ref={ref} src={`https://${domain}/favicon.ico`} alt="" referrerPolicy="no-referrer" loading="lazy" onError={onError} className="size-4" />
      )}
    </span>
  );
}
