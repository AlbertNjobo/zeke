import { Column, Row, Section, Text } from "react-email";
import { Facts, MessageBody, ZekeLayout } from "./layout";

export interface PurchaseOrderEmailProps {
  companyName: string;
  /** The PO line the app logs and the buyer approved. Shown word for word. */
  message: string;
  poNumber: string;
  supplierName: string;
  description: string;
  quantity: number;
  unit: string;
  currency: string;
  unitPrice: number;
  subtotal: number;
  vat: number;
  /** 0.05 for 5%. */
  vatRate: number;
  total: number;
  deliverBy: string;
  deliverTo: string;
  payment: string;
}

const money = (n: number) => n.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

function Line({ label, value, strong }: { label: string; value: string; strong?: boolean }) {
  return (
    <Row>
      <Column className="py-1">
        <Text className={`m-0 text-[14px] leading-[22px] ${strong ? "font-semibold text-ink" : "text-muted"}`}>{label}</Text>
      </Column>
      <Column className="py-1 text-right">
        <Text className={`m-0 text-[14px] leading-[22px] ${strong ? "font-semibold text-ink" : "text-ink"}`}>{value}</Text>
      </Column>
    </Row>
  );
}

export default function PurchaseOrderEmail(props: PurchaseOrderEmailProps) {
  const { companyName, message, poNumber, supplierName, description, quantity, unit, currency, unitPrice, subtotal, vat, vatRate, total, deliverBy, deliverTo, payment } = props;
  return (
    <ZekeLayout
      preview={`${poNumber} from ${companyName}: ${quantity} ${unit} of ${description}, ${currency} ${money(total)} incl. VAT, by ${deliverBy}.`}
      companyName={companyName}
      kicker="Purchase order"
      heading={`${poNumber} for ${supplierName}`}
      reference={poNumber}
      address={deliverTo}
      approved
      footerNote={`Please reply to confirm ${poNumber} and the delivery date. Quote ${poNumber} on your invoice.`}
    >
      <MessageBody message={message} />

      <Section className="mt-6 rounded-[8px] border border-solid border-line px-5 py-4">
        <Row>
          <Column className="pb-2">
            <Text className="m-0 text-[12px] font-semibold uppercase leading-[16px] tracking-[0.06em] text-subtle">Item</Text>
          </Column>
          <Column className="pb-2 text-right">
            <Text className="m-0 text-[12px] font-semibold uppercase leading-[16px] tracking-[0.06em] text-subtle">Amount</Text>
          </Column>
        </Row>
        <Row className="border-none border-t border-solid border-line">
          <Column className="py-3 align-top">
            <Text className="m-0 text-[15px] font-medium leading-[22px] text-ink">{description}</Text>
            <Text className="m-0 text-[13px] leading-[20px] text-subtle">
              {quantity} {unit} × {currency} {money(unitPrice)}
            </Text>
          </Column>
          <Column className="py-3 text-right align-top">
            <Text className="m-0 text-[15px] leading-[22px] text-ink">{money(subtotal)}</Text>
          </Column>
        </Row>
        <Section className="border-none border-t border-solid border-line pt-2">
          <Line label="Subtotal" value={money(subtotal)} />
          <Line label={`VAT ${Math.round(vatRate * 1000) / 10}%`} value={money(vat)} />
          <Line label={`Total ${currency}, incl. VAT`} value={money(total)} strong />
        </Section>
      </Section>

      <Facts
        rows={[
          { label: "Deliver by", value: deliverBy },
          { label: "Deliver to", value: deliverTo },
          { label: "Payment", value: payment },
        ]}
      />
    </ZekeLayout>
  );
}

PurchaseOrderEmail.PreviewProps = {
  companyName: "Oasis Clinics",
  message: "PO-0143: 120 × Masking tape at AED 8.87, total AED 1,117.62 incl. VAT. Deliver to Building 14, Dubai Healthcare City, Dubai, UAE by Mon, 14 Dec 2026.",
  poNumber: "PO-0143",
  supplierName: "Gulf Medical Supplies",
  description: "Masking tape",
  quantity: 120,
  unit: "rolls",
  currency: "AED",
  unitPrice: 8.87,
  subtotal: 1064.4,
  vat: 53.22,
  vatRate: 0.05,
  total: 1117.62,
  deliverBy: "Mon, 14 Dec 2026",
  deliverTo: "Building 14, Dubai Healthcare City, Dubai, UAE",
  payment: "30 days",
} satisfies PurchaseOrderEmailProps;
