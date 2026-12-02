import { redirect } from "next/navigation";

/** The audit log lives under Settings now. */
export default function AuditPage() {
  redirect("/settings/audit");
}
