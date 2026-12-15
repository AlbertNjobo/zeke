import type { ReactNode } from "react";
// Insights renders OpenUI directly (insights-workspace.tsx), so it loads OpenUI's layered stylesheet here
// rather than from the root stylesheet. Chat replies get it from components/zeke/openui-block.tsx.
import "@openuidev/react-ui/layered/styles/index.css";

export default function InsightsLayout({ children }: { readonly children: ReactNode }) {
  return children;
}
