"use client";

import { RiArrowUpLine } from "@remixicon/react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button } from "@/components/base/buttons/button";
import { InputBase, TextField } from "@/components/base/input/input";
import { cx } from "@/utils/cx";

interface ComposerProps {
  id?: string;
  placeholder: string;
  hint?: string;
  className?: string;
}

/**
 * Primary message box on Overview. Sending opens Zeke in the full center canvas (/s)
 * so purchase forms, quote comparisons, and OpenUI views have full width; the side copilot
 * (⌘J) stays available as a quick helper while browsing other pages.
 */
export function Composer({ id, placeholder, hint, className }: ComposerProps) {
  const router = useRouter();
  const [value, setValue] = useState("");

  function send() {
    const text = value.trim();
    setValue("");
    router.push(text ? `/s?q=${encodeURIComponent(text)}` : "/s");
  }

  return (
    <form
      className={cx(
        "flex flex-col gap-2 rounded-lg border border-border-button-default bg-background-primary-default p-1.5 ps-4 shadow-xs transition-colors focus-within:border-accent-300 focus-within:ring-2 focus-within:ring-border-focus-ring",
        className,
      )}
      onSubmit={(event) => {
        event.preventDefault();
        send();
      }}
    >
      <TextField aria-label="Message Zeke" value={value} onChange={setValue} className="flex-1">
        <InputBase
          id={id}
          placeholder={placeholder}
          fieldClassName="border-0 bg-transparent shadow-none px-0 focus-within:ring-0"
          className="text-body-regular"
          trailingAddon={<Button type="submit" iconOnly leadingIcon={RiArrowUpLine} aria-label="Send to Zeke" />}
        />
      </TextField>
      {hint ? <p className="px-0 pb-1 text-caption-1-regular text-text-secondary">{hint}</p> : null}
    </form>
  );
}
