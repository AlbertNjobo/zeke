import { redirect } from "next/navigation";

/** The calendar is a view of Purchases now. */
export default function Page() {
  redirect("/conversations?view=calendar");
}
