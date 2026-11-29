"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button } from "@/components/base/buttons/button";
import { SearchField } from "@/components/base/search-field/search-field";

export function ArchiveSearch({ initialQuery }: { initialQuery: string }) {
  const router = useRouter();
  const [value, setValue] = useState(initialQuery);

  function submit(next: string) {
    const trimmed = next.trim();
    router.push(trimmed ? `/archive?q=${encodeURIComponent(trimmed)}` : "/archive");
  }

  return (
    <search>
      <form
        action="/archive"
        method="GET"
        onSubmit={(event) => {
          event.preventDefault();
          submit(value);
        }}
        className="flex flex-col gap-2 sm:flex-row sm:items-end"
      >
        <SearchField
          label="Search chats"
          name="q"
          shape="rounded"
          value={value}
          onChange={setValue}
          onClear={() => submit("")}
          placeholder="Gloves, quotes, delivery…"
          className="flex-1"
        />
        <Button type="submit" variant="secondary">
          Search
        </Button>
      </form>
    </search>
  );
}
