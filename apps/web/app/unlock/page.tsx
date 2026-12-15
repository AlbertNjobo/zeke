import type { Metadata } from "next";
import { Button } from "@/components/base/buttons/button";
import { Input } from "@/components/base/input/input";
import { ZekeFace } from "@/components/zeke/zeke-face";
import { safeNext } from "@/lib/zeke/access";

export const metadata: Metadata = { title: "Enter access code · Zeke" };

/** The access-code screen. A plain form post, so it works before any client code loads. */
export default async function UnlockPage({ searchParams }: { searchParams: Promise<{ next?: string; error?: string }> }) {
  const params = await searchParams;
  const next = safeNext(params.next);
  const wrong = params.error === "1";
  return (
    <main id="main" className="flex min-h-dvh items-center justify-center bg-background-full px-4 py-12">
      <div className="flex w-full max-w-sm flex-col gap-6 rounded-xl border border-border-button-default bg-background-primary-default p-6 shadow-card">
        <div className="flex items-center gap-3">
          <ZekeFace state="idle" size={40} decorative />
          <div className="flex flex-col">
            <h1 className="text-headline-semibold text-text-primary" translate="no">
              Zeke
            </h1>
            <p className="text-body-2-regular text-text-secondary">This workspace is private. Enter the access code to continue.</p>
          </div>
        </div>
        <form action="/api/unlock" method="post" className="flex flex-col gap-4">
          <input type="hidden" name="next" value={next} />
          <Input
            label="Access code"
            name="code"
            type="password"
            autoComplete="current-password"
            autoFocus
            isRequired
            isInvalid={wrong}
            errorMessage="That code didn't work. Check it and try again."
            inputDir="ltr"
          />
          <Button type="submit" variant="primary">
            Continue
          </Button>
        </form>
      </div>
    </main>
  );
}
