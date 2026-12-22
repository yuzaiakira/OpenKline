import type { Metadata } from "next";
import TerminalClient from "./terminal-client";

export const metadata: Metadata = {
  title: "OpenKline Terminal",
  description: "A independently designed trading terminal powered by the OpenKline chart engine.",
};

export default function TerminalPage() {
  return <TerminalClient />;
}
