"use client";

import { RiArrowUpLine, RiAttachment2 } from "@remixicon/react";
import { useRouter } from "next/navigation";
import { useRef, useState, useTransition } from "react";
import { Button } from "@/components/base/buttons/button";
import { InputBase, TextField } from "@/components/base/input/input";
import { SpinnerGlyph } from "@/components/base/spinner/spinner";
import { ZekeBorderBeam, ZekeMetalCircle } from "@/components/zeke/libraries-fx";
import { cx } from "@/utils/cx";

/** The send button's icon while Zeke's page is opening. */
function SendingIcon({ className }: { className?: string }) {
  return <SpinnerGlyph size="sm" className={cx("text-text-primary", className)} />;
}

interface ComposerProps {
  id?: string;
  placeholder: string;
  hint?: string;
  className?: string;
}

/**
 * Primary message & drop box on Overview. Supports typing a plain-English request OR dropping/attaching
 * a quote PDF, invoice, or product photo to extract details and open Zeke in the full center canvas (/s).
 */
export function Composer({ id, placeholder, hint, className }: ComposerProps) {
  const router = useRouter();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [value, setValue] = useState("");
  const [focused, setFocused] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [uploadingName, setUploadingName] = useState<string | null>(null);
  const [uploadError, setUploadError] = useState<string | null>(null);
  // Navigation to /s can take a moment: keep the text on screen and show the wait until it lands.
  const [navigating, startNavigation] = useTransition();
  const busy = navigating || Boolean(uploadingName);

  function open(href: string) {
    startNavigation(() => router.push(href));
  }

  function send() {
    if (busy) return;
    const text = value.trim();
    open(text ? `/s?q=${encodeURIComponent(text)}` : "/s");
  }

  async function processFile(file: File) {
    setUploadError(null);
    setUploadingName(file.name);
    try {
      const form = new FormData();
      form.append("file", file);
      const res = await fetch("/api/intake-extract", { method: "POST", body: form });
      const data = (await res.json()) as { prompt?: string; error?: string };
      if (!res.ok || !data.prompt) {
        setUploadError(data.error ?? "Could not read that file. Try typing what you need instead.");
        return;
      }
      const combined = value.trim() ? `${value.trim()}\n\n${data.prompt}` : data.prompt;
      open(`/s?q=${encodeURIComponent(combined)}`);
    } catch {
      setUploadError("Upload failed. Check the file size (< 10 MB) and try again.");
    } finally {
      setUploadingName(null);
    }
  }

  function handleDrop(event: React.DragEvent) {
    event.preventDefault();
    setDragging(false);
    const file = event.dataTransfer.files?.[0];
    if (file) void processFile(file);
  }

  return (
    <div className="flex flex-col gap-1.5">
      <ZekeBorderBeam
        size="sm"
        colorVariant="sunset"
        strength={0.35}
        active={focused || Boolean(value.trim()) || dragging || busy}
        borderRadius={10}
      >
        <form
          aria-busy={navigating || undefined}
          onFocus={() => setFocused(true)}
          onBlur={(e) => {
            if (!e.currentTarget.contains(e.relatedTarget)) setFocused(false);
          }}
          onDragOver={(event) => {
            event.preventDefault();
            if (!dragging) setDragging(true);
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={handleDrop}
          className={cx(
            "flex flex-col gap-2 rounded-lg border bg-background-primary-default p-1.5 ps-4 shadow-xs transition-colors focus-within:border-accent-300 focus-within:ring-2 focus-within:ring-border-focus-ring",
            dragging ? "border-accent-400 bg-accent-50/40" : "border-border-button-default",
            className,
          )}
          onSubmit={(event) => {
            event.preventDefault();
            send();
          }}
        >
          <input
            ref={fileInputRef}
            type="file"
            accept=".pdf,.png,.jpg,.jpeg,.webp,.txt,.csv"
            className="sr-only"
            aria-label="Upload quote, invoice, or photo"
            onChange={(event) => {
              const file = event.target.files?.[0];
              event.target.value = "";
              if (file) void processFile(file);
            }}
          />
          <TextField aria-label="Message Zeke" value={value} onChange={setValue} isReadOnly={navigating} className="flex-1">
            <InputBase
              id={id}
              placeholder={
                uploadingName
                  ? `Reading ${uploadingName}…`
                  : dragging
                    ? "Drop quote, invoice, or photo to start request…"
                    : placeholder
              }
              fieldClassName="border-0 bg-transparent shadow-none px-0 focus-within:ring-0"
              className="text-body-regular"
              trailingAddon={
                <div className="flex items-center gap-1.5">
                  <Button
                    type="button"
                    variant="ghost"
                    iconOnly
                    leadingIcon={uploadingName ? SendingIcon : RiAttachment2}
                    aria-label="Attach quote, invoice, or photo"
                    title="Drop or attach quote PDF, invoice, or photo"
                    disabled={busy}
                    onClick={() => fileInputRef.current?.click()}
                  />
                  <ZekeMetalCircle preset="silver" strength={0.7}>
                    <Button
                      type="submit"
                      variant="ghost"
                      iconOnly
                      leadingIcon={navigating ? SendingIcon : RiArrowUpLine}
                      aria-label={navigating ? "Opening Zeke" : "Send to Zeke"}
                      disabled={busy}
                      className="rounded-full text-text-primary hover:bg-transparent active:bg-transparent"
                    />
                  </ZekeMetalCircle>
                </div>
              }
            />
          </TextField>
          {hint ? <p className="px-0 pb-1 text-caption-1-regular text-text-secondary">{hint}</p> : null}
        </form>
      </ZekeBorderBeam>
      {uploadError ? (
        <p role="alert" className="px-1 text-caption-1-regular text-text-error-primary">
          {uploadError}
        </p>
      ) : (
        <p className="px-1 text-center text-caption-1-regular text-text-tertiary">
          Type a request or drop a quote PDF, invoice, or photo
        </p>
      )}
    </div>
  );
}
