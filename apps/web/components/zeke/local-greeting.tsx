"use client";

import { useEffect, useState } from "react";

function greetingForHour(hour: number) {
  if (hour < 12) return "Good morning";
  if (hour < 18) return "Good afternoon";
  return "Good evening";
}

/**
 * Renders a time-of-day greeting in the viewer's own timezone after hydration so a buyer opening
 * Zeke at night never sees "Good morning" from a server timezone mismatch.
 */
export function LocalGreeting({ fallback = "Welcome back" }: { fallback?: string }) {
  const [text, setText] = useState(fallback);

  useEffect(() => {
    setText(greetingForHour(new Date().getHours()));
  }, []);

  return <>{text}</>;
}
