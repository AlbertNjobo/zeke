import type { Metadata } from "next";
import Link from "next/link";
import { ThemeToggle } from "@/components/application/theme/theme-toggle";
import { CharacterSettings } from "@/components/zeke/character-settings";

export const metadata: Metadata = { title: "Appearance" };

export default function AppearanceSettingsPage() {
  return (
    <section className="flex flex-col gap-5">
      <div className="flex flex-col gap-1">
        <h2 className="text-headline-semibold text-text-primary">Appearance</h2>
        <p className="text-body-2-regular text-text-secondary">Light or dark, and how Zeke looks.</p>
      </div>
      <div className="flex items-center justify-between gap-3 rounded-xl border border-border-button-default bg-background-primary-default p-4 shadow-card">
        <span className="text-body-2-medium text-text-primary">Theme</span>
        <ThemeToggle collapsed={false} />
      </div>
      <CharacterSettings />
      <Link href="/screen" className="text-body-2-medium text-accent-700 hover:underline">
        Preview a supplier call →
      </Link>
    </section>
  );
}
