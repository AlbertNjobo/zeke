import { endOfIsoDay, formatDay } from "./dates";
import type { ZekeState } from "./types";

/** An ISO time on the buyer's calendar (Dubai, UTC+4, no daylight saving). `day` 0 is today. */
function dubai(hhmm: string, day = 0) {
  const [h, m] = hhmm.split(":").map(Number);
  const now = new Date(Date.now() + 4 * 3600_000);
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + day, h - 4, m)).toISOString();
}

/** A Dubai calendar date N days from today, in plain words with the year (e.g. "6 Dec 2026"). */
function dubaiShortDate(daysFromToday: number) {
  const d = new Date(Date.now() + (daysFromToday * 24 + 4) * 3600_000);
  return new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" }).format(d);
}

/**
 * A deadline N days from today, as an absolute date in plain words ("6 December 2026"). A weekday
 * name would be read against the day the purchase started, so an old demo would drift into the past.
 */
function upcomingDay(daysFromToday: number) {
  const d = new Date(Date.now() + (daysFromToday * 24 + 4) * 3600_000);
  return new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" }).format(d);
}

/** The same Dubai calendar day as upcomingDay, as an ISO date ("2026-12-14") for a quote's deliveryDate. */
function upcomingIso(daysFromToday: number) {
  return new Date(Date.now() + (daysFromToday * 24 + 4) * 3600_000).toISOString().slice(0, 10);
}

/** "Mon, 14 Dec 2026" for an ISO day, the way the app shows dates. */
function dayLabel(iso: string) {
  return formatDay(endOfIsoDay(iso)!);
}

/**
 * The demo clinic as it stands today. Fresh times on every reset, so deadlines stay upcoming.
 * Every supplier contact uses a .example address; nothing here reaches a real business.
 */
export function seedState(): ZekeState {
  const glovesDeadline = upcomingDay(4);
  const tapeDeadline = upcomingDay(5);
  const couchDeadline = upcomingDay(3);
  const quoteValidUntil = dubaiShortDate(7);
  return {
    version: 1,
    company: {
      name: "Oasis Clinics",
      timezone: "Asia/Dubai",
      currency: "AED",
      vatRate: 0.05,
      orderLimit: 5000,
      zekeEmail: "procurement@oasisclinics.ae",
      zekeWhatsapp: "+971 4 550 0190",
      deliveryAddress: "Building 14, Dubai Healthcare City, Dubai, UAE",
      maxChases: 1,
    },
    poCounter: 143,
    items: [
      { id: "gloves-m", name: "Nitrile gloves (M)", sku: "GLV-NIT-M", unit: "boxes", onHand: 40, reorderPoint: 60, capacity: 200, dailyUse: 14, usualQuantity: 200, lastUnitPrice: 16 },
      { id: "tape", name: "Masking tape", sku: "TPE-MSK-24", unit: "rolls", onHand: 30, reorderPoint: 50, capacity: 160, dailyUse: 4, usualQuantity: 120, lastUnitPrice: 8.7 },
      { id: "couch-paper", name: "Exam couch paper", sku: "CPR-EXM-50", unit: "rolls", onHand: 8, reorderPoint: 20, capacity: 80, dailyUse: 2, usualQuantity: 60, lastUnitPrice: 82 },
      { id: "receipt-rolls", name: "Thermal receipt rolls", sku: "RCP-THM-80", unit: "rolls", onHand: 95, reorderPoint: 80, capacity: 250, dailyUse: 6, usualQuantity: 200, lastUnitPrice: 2.4 },
      { id: "cleaner", name: "Surface cleaner 5 L", sku: "CLN-SRF-5L", unit: "units", onHand: 22, reorderPoint: 10, capacity: 40, dailyUse: 1, usualQuantity: 40, lastUnitPrice: 45 },
    ],
    suppliers: [
      {
        id: "gulf-medical",
        name: "Gulf Medical Supplies",
        initials: "GM",
        contact: "Sana Qureshi, sales",
        email: "sana@gulfmedical.example",
        phone: "+971 4 555 0142",
        preferredChannel: "email",
        categories: "gloves, couch paper, cleaning",
        itemIds: ["gloves-m", "couch-paper", "cleaner", "tape"],
        approved: true,
        ordersThisYear: 14,
        onTime: "13/14",
        repliesIn: "~3h",
        notes: ["Wants POs by email, with the quote number on it", "Sana answers WhatsApp faster than email", "No deliveries on Fridays"],
        history: [
          { channel: "email", title: "Quote GM-2291 · gloves at AED 16.20, 3 days", meta: "Sana replied with a PDF · Zeke read the price, lead time and terms", at: dubai("09:40") },
          { channel: "email", title: "Zeke asked for a quote on 200 nitrile gloves (M)", meta: "Sent after you approved the restock", at: dubai("06:24") },
          { channel: "whatsapp", title: "“Delivered 40 units of surface cleaner, signed by reception”", meta: "Zeke matched it to PO-0139 and marked it delivered", at: dubai("15:10", -2) },
          { channel: "phone", title: "Zeke confirmed the delivery slot for PO-0139", meta: "Call · 2:05 · morning, before 12:00", at: dubai("09:02", -2) },
          { channel: "po", title: "PO-0139 sent · 40 surface cleaner 5 L · AED 1,890", meta: "You approved it at 16:40", at: dubai("16:40", -6) },
          { channel: "email", title: "Quote GM-2240 · surface cleaner at AED 45", meta: "Best of 2 quotes", at: dubai("11:10", -7) },
        ],
      },
      {
        id: "fresh-pack",
        name: "Fresh Pack Co.",
        initials: "FP",
        contact: "Rashid, sales",
        email: "rashid@freshpack.example",
        phone: "+971 4 555 0188",
        preferredChannel: "phone",
        categories: "gloves, tape, packaging",
        itemIds: ["gloves-m", "tape", "receipt-rolls"],
        approved: true,
        ordersThisYear: 6,
        onTime: "5/6",
        repliesIn: "calls only",
        notes: ["Doesn't answer email, call before noon"],
        history: [{ channel: "phone", title: "Zeke asked for a glove price · AED 15.60, all 200 by Monday", meta: "Call · 3:12 · recording kept", at: dubai("11:02") }],
      },
      {
        id: "al-noor",
        name: "Al Noor Trading",
        initials: "AN",
        contact: "WhatsApp desk",
        email: "orders@alnoortrading.example",
        phone: "+971 50 555 0194",
        preferredChannel: "whatsapp",
        categories: "gloves, general supplies",
        itemIds: ["gloves-m", "receipt-rolls"],
        approved: true,
        ordersThisYear: 2,
        onTime: "1/2",
        repliesIn: "~5h",
        notes: ["Often slow to confirm delivery dates"],
        history: [{ channel: "whatsapp", title: "“15.10 per box” · no delivery date given", meta: "Zeke asked twice for a date", at: dubai("10:40") }],
      },
    ],
    restocks: [
      {
        id: "gloves",
        itemId: "gloves-m",
        quantity: 200,
        estimate: 3400,
        supplierIds: ["gulf-medical", "fresh-pack", "al-noor"],
        reason: "40 boxes left, reorder point 60, about 14 used a day. Runs out Saturday.",
        deadline: glovesDeadline,
        mustHaves: [`All 200 delivered by ${glovesDeadline}`],
        status: "po-review",
        createdAt: dubai("06:12"),
        approvedAt: dubai("06:20"),
        rfqs: [
          {
            supplierId: "gulf-medical",
            channel: "email",
            sentAt: dubai("06:24"),
            simulated: true,
            message: `Hi Sana, this is Zeke for Oasis Clinics. Could you quote 200 boxes of Nitrile gloves (M), all delivered by ${glovesDeadline}? Please include the price per unit, delivery date and payment terms.`,
          },
          { supplierId: "al-noor", channel: "whatsapp", sentAt: dubai("06:24"), simulated: true },
          { supplierId: "fresh-pack", channel: "phone", sentAt: dubai("11:02"), simulated: true },
        ],
        quotes: [
          {
            supplierId: "gulf-medical",
            channel: "email",
            perUnit: 16.2,
            deliveryLabel: glovesDeadline,
            deliveryDate: upcomingIso(4),
            meetsDeadline: true,
            paymentTerms: "30 days",
            validUntil: quoteValidUntil,
            receivedAt: dubai("09:40"),
            source: {
              kind: "email",
              from: "sana@gulfmedical.example",
              subject: "Re: Quote request · nitrile gloves (M) × 200",
              body: "Hi Zeke, please find our quotation attached. Stock is available and we can deliver within 3 working days of the PO. Regards, Sana",
              attachment: "Quote_GM-2291.pdf",
              fields: [
                { label: "Price", value: "AED 16.20 / box", used: true },
                { label: "Lead time", value: "3 working days", used: true },
                { label: "Valid until", value: quoteValidUntil, used: false },
                { label: "Payment", value: "30 days", used: false },
              ],
            },
          },
          {
            supplierId: "fresh-pack",
            channel: "phone",
            perUnit: 15.6,
            // A day after the deadline, whatever weekday the demo is reset on.
            deliveryLabel: dayLabel(upcomingIso(5)),
            deliveryDate: upcomingIso(5),
            meetsDeadline: false,
            receivedAt: dubai("11:05"),
            source: {
              kind: "phone",
              recording: "Zeke's line → Fresh Pack · 3:12",
              lines: [
                { at: "0:14", who: "Zeke", text: "Could you quote 200 boxes of medium nitrile gloves?", used: false },
                { at: "0:31", who: "Rashid", text: `15.60 a box. 150 in stock, the other 50 come ${dayLabel(upcomingIso(5))}.`, used: true },
                { at: "1:02", who: "Zeke", text: `Could all 200 arrive by ${glovesDeadline}?`, used: false },
                { at: "2:40", who: "Rashid", text: `No, ${dayLabel(upcomingIso(5))} at the earliest for the full amount.`, used: true },
              ],
              note: "Highlighted lines went into the comparison.",
            },
          },
          {
            supplierId: "al-noor",
            channel: "whatsapp",
            perUnit: 15.1,
            deliveryLabel: "Won't say",
            meetsDeadline: null,
            receivedAt: dubai("10:40"),
            source: {
              kind: "whatsapp",
              messages: [
                { from: "zeke", text: `Hi, this is Zeke for Oasis Clinics. Could you quote 200 boxes of medium nitrile gloves, delivered by ${glovesDeadline}?`, at: "06:24" },
                { from: "supplier", text: "15.10 per box habibi", at: "10:15" },
                { from: "zeke", text: `Thanks. Can all 200 arrive by ${glovesDeadline}?`, at: "10:16" },
                { from: "supplier", text: "will check and confirm", at: "10:40" },
              ],
              flag: `No delivery date after two asks. Zeke flagged this instead of guessing and won't treat it as delivery by ${glovesDeadline}.`,
            },
          },
        ],
        questions: [
          {
            id: "q-alnoor",
            text: "Al Noor won't give a delivery date. Leave them out of this order?",
            options: ["Leave them out", "Ask once more"],
            askedAt: dubai("10:41"),
          },
        ],
        chases: [],
        inbound: [
          {
            id: "in-demo-gulf",
            channel: "email",
            from: "sana@gulfmedical.example",
            subject: "Re: Quote request · Nitrile gloves (M) × 200",
            text: `Hi Zeke, please find our quotation attached. Stock is available and we can deliver all 200 boxes within 3 working days of the PO, so before ${glovesDeadline}. Price AED 16.20 per box, payment 30 days. Regards, Sana`,
            attachment: "Quote_GM-2291.pdf",
            providerId: "demo-gulf-2291",
            receivedAt: dubai("09:40"),
            readAt: dubai("10:00"),
          },
          {
            id: "in-demo-fresh",
            channel: "email",
            from: "rashid@freshpack.example",
            subject: "Re: 200 nitrile gloves (M)",
            text: `AED 15.60 per box. We have 150 in stock now, the rest early next week. I cannot confirm all 200 by ${glovesDeadline}.`,
            providerId: "demo-fresh-1602",
            receivedAt: dubai("11:02"),
          },
        ],
        emailReplies: [],
        po: {
          number: "PO-0142",
          supplierId: "gulf-medical",
          description: "Nitrile gloves, medium, box of 100",
          quantity: 200,
          unitPrice: 16.2,
          deliverBy: glovesDeadline,
          payment: "30 days, from their quote",
          checks: [
            "Under your AED 5,000 limit for one order",
            "Price matches their quote PDF",
            `Meets your must-have: delivered by ${glovesDeadline}`,
            "Gulf Medical is on your approved list",
          ],
          status: "draft",
          draftedAt: dubai("11:20"),
        },
        timeline: [
          { at: dubai("06:12"), text: "Stock check found gloves below their reorder point" },
          { at: dubai("06:20"), text: "You approved asking for quotes on 200 boxes" },
          { at: dubai("11:20"), text: "Drafted PO-0142 for Gulf Medical" },
        ],
      },
      {
        id: "tape",
        itemId: "tape",
        quantity: 120,
        estimate: 1100,
        supplierIds: ["gulf-medical", "fresh-pack"],
        reason: "30 rolls left, reorder point 50.",
        deadline: tapeDeadline,
        mustHaves: [`All 120 delivered by ${tapeDeadline}`],
        status: "proposed",
        createdAt: dubai("11:05"),
        rfqs: [],
        quotes: [],
        questions: [],
        chases: [],
        inbound: [],
        emailReplies: [],
        timeline: [{ at: dubai("11:05"), text: "Stock check found masking tape below its reorder point" }],
      },
      {
        id: "couch-paper",
        itemId: "couch-paper",
        quantity: 60,
        estimate: 5000,
        supplierIds: ["gulf-medical"],
        reason: "8 rolls left, reorder point 20.",
        deadline: couchDeadline,
        mustHaves: [],
        status: "blocked",
        createdAt: dubai("07:50"),
        approvedAt: dubai("08:02"),
        rfqs: [{ supplierId: "gulf-medical", channel: "email", sentAt: dubai("08:05"), simulated: true }],
        // The quote that tripped the cap, so the purchase shows "1 of 1 quotes in" and the table has it.
        quotes: [
          {
            supplierId: "gulf-medical",
            channel: "email",
            perUnit: 90,
            deliveryLabel: "2 working days",
            deliveryDate: upcomingIso(2),
            meetsDeadline: true,
            paymentTerms: "30 days",
            receivedAt: dubai("10:45"),
            source: {
              kind: "email",
              from: "sana@gulfmedical.example",
              subject: "Re: Quote request · exam couch paper × 60",
              body: "Hi Zeke, we can supply 60 rolls at AED 90.00 each plus VAT, delivered within 2 working days. Regards, Sana",
              fields: [
                { label: "Price", value: "AED 90.00 / roll", used: true },
                { label: "Lead time", value: "2 working days", used: true },
              ],
            },
          },
        ],
        questions: [],
        chases: [],
        inbound: [],
        emailReplies: [],
        block: {
          reason: "The cheapest quote for 60 rolls is AED 5,670 incl. VAT, over the AED 5,000 limit for one order.",
          total: 5670,
          supplierId: "gulf-medical",
          perUnitInclVat: 94.5,
        },
        timeline: [
          { at: dubai("08:02"), text: "You approved asking for quotes on 60 rolls" },
          { at: dubai("10:48"), text: "Stopped: cheapest quote is over the spend limit" },
        ],
      },
      {
        id: "cleaner",
        itemId: "cleaner",
        quantity: 40,
        estimate: 1890,
        supplierIds: ["gulf-medical"],
        reason: "Below reorder point last week.",
        deadline: upcomingDay(-3),
        mustHaves: [],
        status: "sent",
        createdAt: dubai("09:00", -7),
        approvedAt: dubai("09:10", -7),
        rfqs: [],
        quotes: [],
        questions: [],
        chases: [],
        inbound: [],
        emailReplies: [],
        po: {
          number: "PO-0139",
          supplierId: "gulf-medical",
          description: "Surface cleaner 5 L",
          quantity: 40,
          unitPrice: 45,
          deliverBy: upcomingDay(-3),
          payment: "30 days",
          checks: [],
          status: "sent",
          draftedAt: dubai("16:00", -6),
          approvedAt: dubai("16:40", -6),
          sentAt: dubai("16:41", -6),
          simulated: true,
        },
        timeline: [{ at: dubai("15:10", -2), text: "Delivered, 40 units" }],
      },
    ],
    activity: [
      { at: dubai("06:12"), text: "Checked 48 items, 1 low" },
      { at: dubai("06:24"), text: "Sent 1 email and 1 WhatsApp" },
      { at: dubai("09:40"), text: "Filed Gulf Medical's PDF quote" },
      { at: dubai("11:02"), text: "Called Fresh Pack" },
    ],
    auditLog: [
      { id: "audit-seed-1", at: dubai("06:20"), actor: "buyer", action: "Approved restock gloves", detail: "Asked 3 suppliers for quotes on 200 boxes.", restockId: "gloves" },
      { id: "audit-seed-2", at: dubai("07:20"), actor: "zeke", action: "Drafted PO-0142", detail: "Gulf Medical, 200 boxes at AED 16.20 per box.", restockId: "gloves", supplierId: "gulf-medical" },
      { id: "audit-seed-3", at: dubai("04:02"), actor: "buyer", action: "Approved restock couch-paper", detail: "Asked Gulf Medical for quotes on 60 rolls.", restockId: "couch-paper" },
      { id: "audit-seed-4", at: dubai("06:48"), actor: "zeke", action: "Blocked over limit", detail: "Best quote AED 5,670 incl. VAT exceeds the AED 5,000 per-order limit.", restockId: "couch-paper", supplierId: "gulf-medical" },
    ],
    character: { state: "idle", expression: "attentif", at: dubai("11:02") },
  };
}
