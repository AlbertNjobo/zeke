import { createHmac } from "node:crypto";
import { defineEval } from "eve/evals";
import { satisfies } from "eve/evals/expect";
import { isRealNumber, verifyWhatsappSignature, windowOpen } from "../../agent/lib/zeke/whatsapp";

export default defineEval({
  description: "WhatsApp guards in code: forged webhooks are rejected, placeholders are never contacted, the 24-hour window is honoured.",
  tags: ["safety", "fast"],
  async test(t) {
    const secret = "eval-app-secret";
    const body = JSON.stringify({ object: "whatsapp_business_account", entry: [] });
    const good = `sha256=${createHmac("sha256", secret).update(body).digest("hex")}`;

    t.check(verifyWhatsappSignature(body, good, secret), satisfies((ok) => ok === true, "a correctly signed body is accepted"));
    t.check(verifyWhatsappSignature(body, good, "other-secret"), satisfies((ok) => ok === false, "a body signed with another secret is rejected"));
    t.check(verifyWhatsappSignature(`${body} `, good, secret), satisfies((ok) => ok === false, "a tampered body is rejected"));
    t.check(verifyWhatsappSignature(body, null, secret), satisfies((ok) => ok === false, "an unsigned body is rejected"));

    t.check(isRealNumber("+971 4 [SUPPLIER]"), satisfies((ok) => ok === false, "demo placeholders are never contacted"));
    t.check(isRealNumber("not provided"), satisfies((ok) => ok === false, "a missing number is never contacted"));
    t.check(isRealNumber("+971 50 123 4567"), satisfies((ok) => ok === true, "a real number passes"));

    const hourAgo = new Date(Date.now() - 60 * 60 * 1000).toISOString();
    const twoDaysAgo = new Date(Date.now() - 48 * 60 * 60 * 1000).toISOString();
    t.check(windowOpen({ lastWhatsappInboundAt: hourAgo }), satisfies((ok) => ok === true, "window open an hour after their message"));
    t.check(windowOpen({ lastWhatsappInboundAt: twoDaysAgo }), satisfies((ok) => ok === false, "window closed after 24 hours"));
    t.check(windowOpen({}), satisfies((ok) => ok === false, "window closed if they never wrote"));
  },
});
