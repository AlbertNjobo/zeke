import { Body, Column, Container, Head, Heading, Hr, Html, Preview, Row, Section, Tailwind, Text, pixelBasedPreset } from "react-email";
import type { ReactNode } from "react";

/**
 * Zeke's email shell: a white card on a warm grey page, a small tangerine mark, the buyer's company
 * in the header and a plain footer saying who sent it and how to answer. Email clients don't read CSS
 * variables, so the app's BoardUI tokens are written out here as their light-mode values.
 */
export const emailTheme = {
  presets: [pixelBasedPreset],
  theme: {
    extend: {
      colors: {
        ink: "#18181b",
        muted: "#52525b",
        subtle: "#71717a",
        line: "#e4e4e7",
        page: "#f4f4f2",
        panel: "#fafaf9",
        accent: "#ff5b1f",
        "accent-text": "#c2410c",
      },
    },
  },
};

export interface LayoutProps {
  preview: string;
  companyName: string;
  /** Small label above the heading, e.g. "Quote request" or "Purchase order". */
  kicker: string;
  heading: string;
  /** The reference suppliers can quote back, e.g. "tape" or "PO-0143". */
  reference?: string;
  children: ReactNode;
  /** One line under the card: what to do next. */
  footerNote?: string;
  /** Where goods go and where the business is, shown in the footer. */
  address?: string;
  /** True only when a person approved this exact message (quote requests, POs, the buyer's own replies). */
  approved?: boolean;
}

export function ZekeLayout({ preview, companyName, kicker, heading, reference, children, footerNote, address, approved }: LayoutProps) {
  return (
    <Html lang="en" dir="ltr">
      <Tailwind config={emailTheme}>
        <Head />
        <Body className="m-0 bg-page font-sans text-ink">
          <Preview>{preview}</Preview>
          <Container className="mx-auto max-w-[600px] px-4 py-8">
            <Section className="pb-4">
              <Row>
                <Column className="w-[28px]">
                  <div className="h-[22px] w-[22px] rounded-[7px] bg-accent" />
                </Column>
                <Column>
                  <Text className="m-0 text-[15px] font-semibold leading-[22px] text-ink">
                    Zeke <span className="font-normal text-subtle">for {companyName}</span>
                  </Text>
                </Column>
              </Row>
            </Section>

            <Section className="rounded-[12px] border border-solid border-line bg-white px-7 py-7">
              <Text className="m-0 text-[12px] font-semibold uppercase leading-[16px] tracking-[0.06em] text-accent-text">
                {kicker}
                {reference ? <span className="font-normal text-subtle"> · Ref {reference}</span> : null}
              </Text>
              <Heading as="h1" className="mb-0 mt-2 text-[22px] font-semibold leading-[30px] text-ink">
                {heading}
              </Heading>
              {children}
            </Section>

            {footerNote ? <Text className="mb-0 mt-5 px-1 text-[14px] leading-[22px] text-muted">{footerNote}</Text> : null}
            <Hr className="my-5 border-none border-t border-solid border-line" />
            <Text className="m-0 px-1 text-[12px] leading-[18px] text-subtle">
              Sent by Zeke, the purchasing assistant for {companyName}.
              {approved ? ` Someone at ${companyName} approved this message before it was sent.` : ""}
              {address ? ` ${address}.` : ""}
            </Text>
          </Container>
        </Body>
      </Tailwind>
    </Html>
  );
}

/** The approved message, word for word, one paragraph per line break. */
export function MessageBody({ message }: { message: string }) {
  return (
    <>
      {message
        .split(/\n{2,}|\n/)
        .map((p) => p.trim())
        .filter(Boolean)
        .map((p, i) => (
          <Text key={i} className="mb-0 mt-4 text-[15px] leading-[24px] text-ink">
            {p}
          </Text>
        ))}
    </>
  );
}

/** A label/value list in a soft panel: the facts a supplier needs at a glance. */
export function Facts({ rows }: { rows: { label: string; value: string }[] }) {
  return (
    <Section className="mt-6 rounded-[8px] border border-solid border-line bg-panel px-5 py-2">
      {rows.map((row, i) => (
        <Row key={row.label} className={i > 0 ? "border-none border-t border-solid border-line" : undefined}>
          <Column className="w-[38%] py-3 align-top">
            <Text className="m-0 text-[13px] leading-[20px] text-subtle">{row.label}</Text>
          </Column>
          <Column className="py-3 align-top">
            <Text className="m-0 text-[14px] font-medium leading-[20px] text-ink">{row.value}</Text>
          </Column>
        </Row>
      ))}
    </Section>
  );
}
