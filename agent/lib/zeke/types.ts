/**
 * Zeke's domain, shared by the agent's tools and the web app.
 * Times are ISO strings; the web app formats them in the buyer's timezone.
 */

export type Channel = "email" | "whatsapp" | "phone";

export interface ApprovalRule {
  id: string;
  name: string;
  minAmount: number;
  maxAmount?: number;
  approvers: string[];
  autoApprove?: boolean;
}

export type DigestCadence = "instant" | "daily" | "off";

export interface NotificationPrefs {
  poReady: DigestCadence;
  supplierReply: DigestCadence;
  lowStock: DigestCadence;
  overCap: DigestCadence;
}

export interface SavedView {
  id: string;
  scope: "purchases" | "suppliers";
  name: string;
  filter?: string;
  query?: string;
  preferredOnly?: boolean;
  channel?: Channel | "all";
}

export interface RequestDraft {
  id: string;
  updatedAt: string;
  need: string;
  category?: string;
  quantity?: number;
  unit?: string;
  spec?: string;
  deliveryCity?: string;
  deliverBy?: string;
  budget?: number;
  mustHaves?: string[];
  includeNewSuppliers?: boolean;
  hasSupplierInMind?: boolean;
  preferredSupplierId?: string;
}

export interface Company {
  name: string;
  timezone: string;
  currency: string;
  vatRate: number;
  /** No single purchase order may exceed this, VAT included. */
  orderLimit: number;
  zekeEmail: string;
  zekeWhatsapp: string;
  deliveryAddress: string;
  /** How many reminders Zeke may send one supplier on an open RFQ. */
  maxChases: number;
  /** The owner's own addresses. Real email only ever goes to these unless emailMode is "everyone". */
  ownerEmails?: string[];
  /** "owner-only" (default): every other recipient is simulated, so testing never reaches a real business. */
  emailMode?: "owner-only" | "everyone";
  /** What Zeke's agents may do on their own (Settings → Agents). Missing keys use the defaults. */
  agents?: { stockWatch?: boolean; discoverByDefault?: boolean; autoAward?: boolean };
  /** Configurable spend-based approval policy tiers (Settings → Policies & digests). */
  approvalRules?: ApprovalRule[];
  /** Per-topic alert & digest cadence (Settings → Policies & digests). */
  notificationPrefs?: NotificationPrefs;
}

export interface StockItem {
  id: string;
  name: string;
  sku: string;
  unit: string;
  onHand: number;
  reorderPoint: number;
  /** Bar scale for stock views. */
  capacity: number;
  dailyUse: number;
  /** What Zeke asks for by default. */
  usualQuantity: number;
  /** Last price paid per unit, before VAT, for rough estimates. */
  lastUnitPrice: number;
  /** False for one-off things a buyer requested: in the catalog, but not watched for low stock. */
  tracked?: boolean;
  /** Plain-words category used to match suppliers, e.g. "food packaging". */
  category?: string;
}

export interface SupplierEvent {
  channel: Channel | "po";
  title: string;
  meta: string;
  at: string;
}

export interface Supplier {
  id: string;
  name: string;
  initials: string;
  contact: string;
  email: string;
  phone: string;
  /** The channel this supplier actually answers. */
  preferredChannel: Channel;
  categories: string;
  itemIds: string[];
  approved: boolean;
  ordersThisYear: number;
  onTime: string;
  repliesIn: string;
  notes: string[];
  history: SupplierEvent[];
  /** Known suppliers came from the buyer's directory; new ones came from research and need approval. */
  source?: "known" | "new";
  sourceUrl?: string;
  vettingNote?: string;
  /** From the search that found a new supplier: its website's picture, area, rating and site. */
  imageUrl?: string;
  area?: string;
  rating?: number;
  website?: string;
  /** Last time this supplier messaged Zeke on WhatsApp; opens the 24-hour free-form window. */
  lastWhatsappInboundAt?: string;
  /** Preferred vendor badge (Omnea-style supplier intelligence). */
  preferred?: boolean;
  /** Risk classification for supplier vetting. */
  riskTier?: "low" | "moderate" | "high";
  /** Standard commercial payment terms (e.g. "Net 30"). */
  paymentTerms?: string;
  /** Expected delivery SLA (e.g. "2–3 business days"). */
  leadTimeSla?: string;
  /** Classification tags (e.g. "Tier 1", "Medical", "Local"). */
  tags?: string[];
  /** Custom metadata key-value pairs added by the buyer (+ Add field). */
  customFields?: { key: string; value: string }[];
}

export interface ShortlistEntry {
  supplierId: string;
  /** How well a known supplier fits: carries the item, lists its category, or is a general fallback. */
  fit?: "carries" | "category" | "general";
  channel: Channel;
  isNew: boolean;
  vettingNote: string;
  draftMessage: string;
  /** The buyer unticked this supplier when approving: on the list, but not asked. */
  excluded?: boolean;
}

export interface Shortlist {
  proposedAt: string;
  entries: ShortlistEntry[];
  status: "proposed" | "approved" | "rejected";
  decidedAt?: string;
}

export interface Discovery {
  status: "running" | "done" | "failed" | "stopped";
  startedAt: string;
  finishedAt?: string;
  /** How many new candidates it added to the shortlist. */
  added?: number;
  /** What the search did, step by step, so the buyer can watch it live. Newest last, capped. */
  log?: DiscoveryEvent[];
}

/**
 * One step of a supplier search. Written by code from what a search or site check returned, never
 * from the model's own words, so pictures and links only ever come from a real result.
 */
export interface DiscoveryEvent {
  at: string;
  /** search: a query ran; found: a business turned up; checked: its website was read;
   *  picked: it joined the shortlist; passed: it was left out. */
  kind: "search" | "found" | "checked" | "picked" | "passed";
  /** The query for a search; the business name for the rest. */
  text: string;
  source?: "places" | "web" | "site";
  /** How many results a search returned. */
  count?: number;
  area?: string;
  rating?: number;
  website?: string;
  imageUrl?: string;
  mapsUrl?: string;
  /** One plain line: what the check found, or why it was left out. */
  note?: string;
}

export interface ChaseRecord {
  supplierId: string;
  channel: Channel;
  sentAt: string;
  simulated: boolean;
  note: string;
}

/** A stored supplier file. The id is the SHA-256 of its bytes; the bytes live in Blob or .zeke/attachments. */
export interface AttachmentRef {
  id: string;
  filename: string;
  mimeType: string;
  size: number;
}

/** Untrusted supplier words filed on the thread. Never treated as instructions. */
export interface InboundMessage {
  id: string;
  channel: Channel;
  from: string;
  text: string;
  subject?: string;
  attachment?: string;
  /** Stored files. Older state may hold `{ filename, url }` entries without an id. */
  attachments?: (AttachmentRef | { filename: string; url?: string; id?: undefined })[];
  /** Provider event/message id, used to dedupe retried webhooks. */
  providerId?: string;
  receivedAt: string;
  readAt?: string;
}

export type QuoteSource =
  | {
      kind: "email";
      from: string;
      subject: string;
      body: string;
      attachment?: string;
      fields: { label: string; value: string; used: boolean }[];
    }
  | { kind: "phone"; recording: string; lines: { at: string; who: string; text: string; used: boolean }[]; note: string }
  | { kind: "whatsapp"; messages: { from: "zeke" | "supplier"; text: string; at: string }[]; flag?: string };

/** One parsed line of a quote document. */
export interface QuoteLine {
  description: string;
  quantity: number;
  unitPrice: number;
  lineTotal: number;
}

export interface Quote {
  supplierId: string;
  channel: Channel;
  perUnit: number;
  /** Plain words, e.g. "Thursday", "Next Monday", "Won't say". */
  deliveryLabel: string;
  /**
   * The Dubai date ("2026-12-14") all the quantity arrives, when the supplier gave one or a lead time.
   * When set, the deadline check is done in code from this date, never from the model's judgement.
   */
  deliveryDate?: string;
  /** Whether all the quantity arrives by the restock's deadline. null when the supplier didn't say. */
  meetsDeadline: boolean | null;
  paymentTerms?: string;
  validUntil?: string;
  receivedAt: string;
  source: QuoteSource;
  /** Set when the quote was read from a file by parse_quote. */
  attachmentId?: string;
  lines?: QuoteLine[];
  /** The total the document states, before VAT, checked against the lines in code. */
  statedTotal?: number;
  currency?: string;
  /** The parser's confidence, 0 to 1. */
  confidence?: number;
  /** Why this quote needs a person to check it before any PO; set in code. */
  lowConfidence?: string;
}

export interface Question {
  id: string;
  text: string;
  options: string[];
  askedAt: string;
  answer?: string;
  answeredAt?: string;
}

/** An append-only record of who decided what. Never rewritten by tools or actions. */
export interface AuditEvent {
  id: string;
  at: string;
  actor: "zeke" | "buyer" | "system";
  action: string;
  detail: string;
  restockId?: string;
  supplierId?: string;
}

export interface QuoteAssessment {
  supplierId: string;
  totalInclVat: number;
  eligible: boolean;
  reasons: string[];
}

/** The result of a deterministic comparison, stored on the restock for the buyer to see. */
export interface QuoteComparison {
  comparedAt: string;
  quantity: number;
  deadline: string;
  limit: number;
  assessed: QuoteAssessment[];
  winner?: { supplierId: string; totalInclVat: number; reason: string };
  overLimit?: { total: number; overBy: number };
}

export type PoStatus = "draft" | "approved" | "sent" | "held";

export interface PoRoleApproval {
  role: string;
  approvedAt: string;
}

export interface PurchaseOrder {
  number: string;
  supplierId: string;
  description: string;
  quantity: number;
  unitPrice: number;
  deliverBy: string;
  payment: string;
  checks: string[];
  status: PoStatus;
  draftedAt: string;
  approvedAt?: string;
  sentAt?: string;
  simulated?: boolean;
  /** Per-role sign-offs recorded against the active Approval Policy Matrix tier. */
  approvals?: PoRoleApproval[];
}

export interface DeliveryReceipt {
  receivedAt: string;
  quantityReceived: number;
  onTime: boolean;
  conditionNote?: string;
  stockUpdated: boolean;
}

export interface InvoiceCheck {
  number: string;
  amountInclVat: number;
  expectedInclVat: number;
  checkedAt: string;
  status: "matched" | "variance";
  varianceAmount: number;
  note?: string;
}

/**
 * proposed   → Zeke suggested a restock, waiting for the buyer's yes
 * approved   → buyer said yes, Zeke may ask suppliers
 * collecting → requests sent, quotes coming in
 * po-review  → a draft PO waits for the buyer
 * blocked    → the best option breaks a rule (spend limit), Zeke stopped
 * sent       → PO approved and sent
 * skipped    → buyer said no, nothing was sent
 */
export type RestockStatus = "proposed" | "approved" | "collecting" | "po-review" | "blocked" | "sent" | "skipped";

export interface RfqRecord {
  supplierId: string;
  channel: Channel;
  sentAt: string;
  simulated: boolean;
  /** Why it didn't really go out, e.g. "no email on file". */
  simulatedReason?: string;
  /** Exact outbound copy, kept so the mail thread can show what was sent. */
  message?: string;
  /**
   * The provider refused this send (e.g. a WhatsApp 401). Kept, not dropped, so the purchase never
   * shows "Not asked" or a finished step for a request that didn't go out. A retry replaces it.
   */
  failed?: boolean;
  /** The provider's error, as recorded. The app explains it in plain words with failureText(). */
  error?: string;
  /** How many times Zeke has tried this supplier. */
  attempts?: number;
}

export interface EmailReply {
  id: string;
  supplierId: string;
  channel?: Channel;
  to: string;
  text: string;
  sentAt: string;
  simulated: boolean;
  providerMessageId?: string;
}

/** What the buyer asked for, when a purchase starts from a request rather than low stock. */
export interface PurchaseSpec {
  need: string;
  quantity: number;
  unit: string;
  spec: string;
  deliveryCity: string;
  /** Plain words or a date, e.g. "15 December". */
  deliverBy: string;
  budget?: number;
  currency: string;
  mustHaves: string[];
  /** Whether Zeke should look beyond the buyer's directory. */
  includeNewSuppliers: boolean;
  /** Who confirmed this spec and when; set only by the app. */
  confirmedAt?: string;
}

export interface Restock {
  id: string;
  /** "stock": proposed from low stock. "request": the buyer asked. Older state has none, meaning stock. */
  origin?: "stock" | "request";
  request?: PurchaseSpec;
  itemId: string;
  quantity: number;
  estimate: number;
  supplierIds: string[];
  reason: string;
  /** Must-have delivery deadline in plain words, e.g. "Thursday". */
  deadline: string;
  mustHaves: string[];
  status: RestockStatus;
  sessionId?: string;
  createdAt: string;
  approvedAt?: string;
  rfqs: RfqRecord[];
  quotes: Quote[];
  questions: Question[];
  po?: PurchaseOrder;
  block?: { reason: string; total: number; supplierId: string; perUnitInclVat: number };
  /** Cheapest quote that met every must-have, computed by compare_quotes. */
  recommendation?: QuoteComparison;
  shortlist?: Shortlist;
  /** Set while the PO is being sent, so the app and the agent never both send it. */
  poClaimAt?: string;
  /** Set while quote requests are being sent, so the app and the agent never both send. */
  rfqClaimAt?: string;
  /** Background search for new suppliers. Runs beside the shortlist; never blocks the buyer. */
  discovery?: Discovery;
  chases: ChaseRecord[];
  inbound: InboundMessage[];
  emailReplies: EmailReply[];
  timeline: { at: string; text: string }[];
  /** Goods receipt recorded after PO is sent; automatically replenishes tracked stock. */
  delivery?: DeliveryReceipt;
  /** 3-way invoice check against PO total incl. VAT. */
  invoice?: InvoiceCheck;
}

/** A short-lived character cue written by eve hooks; the UI expires it. */
export interface CharacterCue {
  state: "idle" | "thinking" | "working" | "waiting" | "blocked" | "done" | "alert" | "notify" | "celebrate" | "curious";
  expression?: string;
  at: string;
  note?: string;
}

/** A procurement lesson learned from a human decision or added explicitly by the buyer. */
export interface PlaybookLesson {
  id: string;
  at: string;
  source: "learned" | "manual";
  category: "supplier" | "pricing" | "policy" | "delivery";
  rule: string;
  supplierId?: string;
  restockId?: string;
}

export interface ZekeState {
  version: number;
  company: Company;
  items: StockItem[];
  suppliers: Supplier[];
  restocks: Restock[];
  poCounter: number;
  activity: { at: string; text: string }[];
  auditLog: AuditEvent[];
  /** Curated Context Memory: past decision lessons & buyer rules; only the top 3 relevant are surfaced per task. */
  playbook?: PlaybookLesson[];
  character?: CharacterCue;
  /** Digests of WhatsApp messages already sent, so a retried tool call cannot send twice. */
  whatsappSent?: Record<string, { at: string; providerMessageId?: string }>;
  /** SMS digests already sent through Twilio, so a retried tool call cannot text twice. */
  smsSent?: Record<string, { at: string; providerMessageId?: string }>;
  /**
   * Messages for Zeke that couldn't be delivered (agent down or redeploying). Kept, not lost: they are
   * delivered, oldest first, the next time the app reaches Zeke.
   */
  agentOutbox?: { restockId: string | null; message: string; at: string; attempts: number }[];
  /** Per email-thread state, keyed by restock id + supplier id. */
  emailThreads?: Record<string, { resolvedAt?: string }>;
  /** Saved chats the owner tidied out of the archive. Hidden, not deleted, so it can be undone. */
  hiddenChats?: string[];
  /** Saved filter views on Purchases and Suppliers. */
  savedViews?: SavedView[];
  /** Auto-saved in-progress purchase request drafts. */
  drafts?: RequestDraft[];
  /** Last timestamp when the buyer cleared the notification bell. */
  notificationsReadAt?: string;
}
