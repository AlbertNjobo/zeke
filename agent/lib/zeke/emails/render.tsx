import { render } from "react-email";
import MessageEmail from "./message";
import PurchaseOrderEmail, { type PurchaseOrderEmailProps } from "./purchase-order";
import QuoteRequestEmail, { type QuoteRequestEmailProps } from "./quote-request";

/**
 * What an email is about, so the send can render the right template. The approved message text is
 * always passed separately and shown word for word; these fields only add the layout around it.
 */
export type EmailContent =
  | ({ kind: "quote-request" } & Omit<QuoteRequestEmailProps, "message" | "companyName">)
  | ({ kind: "purchase-order" } & Omit<PurchaseOrderEmailProps, "message" | "companyName">)
  | { kind: "reply"; about: string; reference?: string }
  | { kind: "test" }
  | { kind: "message" };

export interface RenderedEmail {
  subject: string;
  html: string;
  text: string;
}

/**
 * Subjects carry "[Ref <id>]", which the inbound route reads to file a reply on the right purchase
 * even when the same supplier has more than one open.
 */
export async function renderEmail(content: EmailContent, message: string, companyName: string): Promise<RenderedEmail> {
  const ref = (id?: string) => (id ? ` [Ref ${id}]` : "");
  let subject: string;
  let element: React.ReactElement;
  switch (content.kind) {
    case "quote-request": {
      const { kind: _kind, ...props } = content;
      subject = `${props.reminder ? "Reminder: quote" : "Quote request"} for ${props.quantity} ${props.unit} of ${props.item} · ${companyName}${ref(props.reference)}`;
      element = <QuoteRequestEmail {...props} message={message} companyName={companyName} />;
      break;
    }
    case "purchase-order": {
      const { kind: _kind, ...props } = content;
      subject = `${props.poNumber}: purchase order from ${companyName}`;
      element = <PurchaseOrderEmail {...props} message={message} companyName={companyName} />;
      break;
    }
    case "reply":
      subject = `Re: ${content.about} · ${companyName}${ref(content.reference)}`;
      element = <MessageEmail message={message} companyName={companyName} kicker="Message" heading={`About ${content.about}`} reference={content.reference} approved />;
      break;
    case "test":
      // Worded like an ordinary business note: Gmail rejected "This is a test email… if you can read it" as spam.
      subject = `Zeke's email for ${companyName} is connected`;
      element = (
        <MessageEmail
          message={message}
          companyName={companyName}
          kicker="Setup"
          heading="Your purchasing email is connected"
          footerNote="Sent because you asked for it in Settings → Channels."
        />
      );
      break;
    case "message":
      subject = `Message from Zeke · ${companyName}`;
      element = <MessageEmail message={message} companyName={companyName} kicker="Message" heading={`From ${companyName}`} />;
      break;
  }
  const [html, text] = await Promise.all([render(element), render(element, { plainText: true })]);
  return { subject, html, text };
}
