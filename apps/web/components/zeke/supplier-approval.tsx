"use client";

import { useState, useTransition } from "react";
import { approveSupplier } from "@/app/actions";
import { Button } from "@/components/base/buttons/button";

export function SupplierApproval({ supplierId, name, compact = false }: { supplierId: string; name: string; compact?: boolean }) {
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string>();

  return (
    <div className="flex flex-wrap items-center gap-2.5">
      <Button
        size="small"
        aria-label={`Approve ${name}`}
        disabled={pending}
        isLoading={pending}
        onClick={() =>
          startTransition(async () => {
            setError(undefined);
            try {
              const result = await approveSupplier(supplierId);
              if (!result.ok) setError(result.error ?? "That didn't work.");
            } catch {
              setError("That didn't work. Try again.");
            }
          })
        }
      >
        {pending ? "Approving…" : compact ? "Approve" : `Approve ${name}`}
      </Button>
      {error ? <span role="alert" className="text-body-2-regular text-text-error-primary">{error}</span> : null}
    </div>
  );
}
