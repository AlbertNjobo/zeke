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
        onClick={() =>
          startTransition(async () => {
            setError(undefined);
            try {
              await approveSupplier(supplierId);
            } catch (e) {
              setError(e instanceof Error ? e.message : "That didn't work.");
            }
          })
        }
      >
        {compact ? "Approve" : `Approve ${name}`}
      </Button>
      {error ? <span role="alert" className="text-body-2-regular text-text-error-primary">{error}</span> : null}
    </div>
  );
}
