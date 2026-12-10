import { MessageBody, ZekeLayout } from "./layout";

export interface MessageEmailProps {
  companyName: string;
  /** Written by the buyer (an inbox reply) or the app (a test). Shown word for word. */
  message: string;
  kicker: string;
  heading: string;
  reference?: string;
  /** The buyer wrote it themselves, so it was approved by a person. */
  approved?: boolean;
  footerNote?: string;
}

/** A plain message in Zeke's shell: the buyer's replies from the inbox, and the Settings test email. */
export default function MessageEmail({ companyName, message, kicker, heading, reference, approved, footerNote }: MessageEmailProps) {
  return (
    <ZekeLayout
      preview={message.slice(0, 120)}
      companyName={companyName}
      kicker={kicker}
      heading={heading}
      reference={reference}
      approved={approved}
      footerNote={footerNote ?? "Reply to this email to answer."}
    >
      <MessageBody message={message} />
    </ZekeLayout>
  );
}

MessageEmail.PreviewProps = {
  companyName: "Oasis Clinics",
  message: "Thanks Sana. Could you also confirm the tape is 24 mm wide? If so we'll go ahead.",
  kicker: "Message",
  heading: "About Masking tape",
  reference: "tape",
  approved: true,
} satisfies MessageEmailProps;
