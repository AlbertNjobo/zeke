import { Button, Section, Text } from "react-email";
import { Facts, MessageBody, ZekeLayout } from "./layout";

export interface QuoteRequestEmailProps {
  companyName: string;
  /** The exact copy the buyer approved on the shortlist (or Zeke's reminder). Shown word for word. */
  message: string;
  item: string;
  quantity: number;
  unit: string;
  /** "Mon, 14 Dec 2026". */
  deliverBy: string;
  deliverTo?: string;
  reference?: string;
  /** A follow-up to an earlier request rather than the first ask. */
  reminder?: boolean;
  /** wa.me link to Zeke's WhatsApp, set only when WhatsApp is live, so the supplier can answer there. */
  whatsappLink?: string;
}

export default function QuoteRequestEmail(props: QuoteRequestEmailProps) {
  const { companyName, message, item, quantity, unit, deliverBy, deliverTo, reference, reminder, whatsappLink } = props;
  const what = `${quantity} ${unit} of ${item}`;
  return (
    <ZekeLayout
      preview={`${reminder ? "Reminder: " : ""}${companyName} would like a quote for ${what} by ${deliverBy}.`}
      companyName={companyName}
      kicker={reminder ? "Reminder · quote request" : "Quote request"}
      heading={what}
      reference={reference}
      address={deliverTo}
      approved={!reminder}
      footerNote={
        whatsappLink
          ? "Reply to this email or on WhatsApp with your quote. A PDF or a photo of your quotation is fine."
          : "Reply to this email with your quote. A PDF or a photo of your quotation is fine."
      }
    >
      <MessageBody message={message} />
      <Facts
        rows={[
          { label: "Item", value: item },
          { label: "Quantity", value: `${quantity} ${unit}` },
          { label: "Delivered by", value: deliverBy },
          ...(deliverTo ? [{ label: "Deliver to", value: deliverTo }] : []),
        ]}
      />
      <Text className="mb-0 mt-6 text-[13px] font-semibold leading-[20px] text-ink">Please include</Text>
      <Text className="m-0 text-[14px] leading-[22px] text-muted">
        · Price per unit, before VAT
        <br />· The date all {quantity} {unit} can arrive
        <br />· Payment terms and how long the price is valid
      </Text>
      {whatsappLink ? (
        <Section className="mt-6">
          <Button href={whatsappLink} className="rounded-[8px] bg-ink px-5 py-3 text-[14px] font-semibold leading-[20px] text-white">
            Reply on WhatsApp
          </Button>
          <Text className="mb-0 mt-2 text-[13px] leading-[20px] text-muted">Opens a chat with Zeke with the reference filled in. Send it, then add your quote.</Text>
        </Section>
      ) : null}
    </ZekeLayout>
  );
}

QuoteRequestEmail.PreviewProps = {
  companyName: "Oasis Clinics",
  message:
    "Hi Sana, this is Zeke for Oasis Clinics. Could you quote 120 rolls of Masking tape, all delivered by Mon, 14 Dec 2026? Please include the price per unit, delivery date and payment terms.",
  item: "Masking tape",
  quantity: 120,
  unit: "rolls",
  deliverBy: "Mon, 14 Dec 2026",
  deliverTo: "Building 14, Dubai Healthcare City, Dubai, UAE",
  reference: "tape",
} satisfies QuoteRequestEmailProps;
