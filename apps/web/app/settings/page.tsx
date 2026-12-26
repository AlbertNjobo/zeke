import type { Metadata } from "next";
import { BusinessProfileForm } from "@/components/zeke/business-profile-form";
import { getState } from "@/lib/zeke/server";

export const metadata: Metadata = { title: "Company & sending" };

export default async function BusinessProfilePage() {
  const { company } = await getState();
  return (
    <section className="flex flex-col gap-4">
      <div className="flex flex-col gap-1">
        <h2 className="text-headline-semibold text-text-primary">Company &amp; sending</h2>
        <p className="text-body-2-regular text-text-secondary">
          Goes on every purchase order and quote request. Zeke never sends an order over your spend cap.
        </p>
      </div>
      <BusinessProfileForm
        initial={{
          name: company.name,
          deliveryAddress: company.deliveryAddress,
          zekeEmail: company.zekeEmail,
          zekeWhatsapp: company.zekeWhatsapp,
          orderLimit: company.orderLimit,
          vatPercent: Math.round(company.vatRate * 10000) / 100,
          maxChases: company.maxChases,
        }}
        currency={company.currency}
        senderFromServer={process.env.ZEKE_FROM_EMAIL?.trim().replace(/^.*<([^>]+)>.*$/, "$1") || undefined}
      />
    </section>
  );
}
