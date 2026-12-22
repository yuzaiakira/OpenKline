import type { Viewport } from "next";
import type { ReactNode } from "react";
import { designSystemComponentCss } from "../../../dist/src/design-system/components.js";
import { iconRegistryCss } from "../../../dist/src/design-system/icon-registry.js";
import { designSystemTokenCss } from "../../../dist/src/design-system/tokens.js";

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <head><style dangerouslySetInnerHTML={{ __html: `${designSystemTokenCss}\n${designSystemComponentCss}\n${iconRegistryCss}` }} /></head>
      <body style={{ margin: 0, fontFamily: "var(--ok-type-sans)" }}>{children}</body>
    </html>
  );
}
