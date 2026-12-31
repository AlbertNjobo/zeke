"use client";

import { Children, useState, type ReactNode } from "react";
import { Button } from "@/components/base/buttons/button";

/** A list that shows its first few rows, and the rest on request. */
export function ShowMore({ first, label, children }: { first: number; label: string; children: ReactNode }) {
  const [all, setAll] = useState(false);
  const rows = Children.toArray(children);
  const more = rows.length > first;
  return (
    <>
      <ul className="flex flex-col divide-y divide-separator-border">{all ? rows : rows.slice(0, first)}</ul>
      {more ? (
        <Button size="small" variant="ghost" aria-expanded={all} className="-ms-2.5 w-fit text-text-secondary" onClick={() => setAll((v) => !v)}>
          {all ? "Show fewer" : label}
        </Button>
      ) : null}
    </>
  );
}
