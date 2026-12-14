import { ownerEmails, zekeIdentity } from "@zeke/outbound";
import { diagnoseWhatsapp, isRealNumber, whatsappHealthSummary, windowOpen } from "@zeke/whatsapp";
import { EmailSettings } from "@/components/zeke/email-settings";
import { WhatsAppSettings } from "@/components/zeke/whatsapp-settings";
import { ZekeFace } from "@/components/zeke/zeke-face";
import { ZekeIdentityCard } from "@/components/zeke/zeke-identity";
import { getState } from "@/lib/zeke/server";

export const dynamic = "force-dynamic";

/** Zeke's own page in Settings: who suppliers are talking to, on which address and number. */
export default async function ZekeSettingsPage({ searchParams }: { searchParams: Promise<{ check?: string; waba?: string; biz?: string }> }) {
  const params = await searchParams;
  if (params.check === "whatsapp") {
    const diag = await diagnoseWhatsapp({ wabaId: params.waba, bizId: params.biz });
    console.info("[zeke:whatsapp:diag]", JSON.stringify(diag));
  }
  const state = await getState();
  const { company } = state;
  const identity = await zekeIdentity(company);
  const whatsappHealth = identity[1].live ? await whatsappHealthSummary(params.waba).catch(() => undefined) : undefined;
  const now = Date.now();
  const whatsappTargets = state.suppliers
    .filter((s) => isRealNumber(s.phone))
    .map((s) => ({ id: s.id, name: s.name, phone: s.phone, windowOpen: windowOpen(s, now) }));
  return (
    <div className="flex flex-col gap-8">
      <section className="flex flex-col gap-4">
        <div className="flex items-center gap-3">
          <ZekeFace state="idle" size={40} decorative />
          <div className="flex flex-col">
            <h2 className="text-headline-semibold text-text-primary" translate="no">
              Zeke
            </h2>
            <p className="text-body-2-regular text-text-secondary">
              Buying for {company.name}. Suppliers reach Zeke on these, and every reply is filed on the purchase it belongs to.
            </p>
          </div>
        </div>
        <ZekeIdentityCard identity={identity} />
        <p className="text-caption-1-regular text-text-tertiary">
          Off means that channel isn&apos;t connected on this server, so Zeke records the message without sending it.
        </p>
      </section>
      <EmailSettings
        initialEmails={company.ownerEmails ?? []}
        envEmails={ownerEmails({ ...company, ownerEmails: [] })}
        initialMode={company.emailMode ?? "owner-only"}
        emailLive={identity[0].live}
      />
      <WhatsAppSettings targets={whatsappTargets} whatsappLive={identity[1].live} health={whatsappHealth} />
    </div>
  );
}
