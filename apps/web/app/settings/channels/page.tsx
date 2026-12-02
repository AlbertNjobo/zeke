import { redirect } from "next/navigation";

/** Channels now live on Zeke's own settings page. */
export default function ChannelsSettingsPage() {
  redirect("/settings/zeke");
}
