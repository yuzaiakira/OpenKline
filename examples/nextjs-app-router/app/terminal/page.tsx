import type { Metadata } from "next";
import TerminalClient from "./terminal-client";

export const metadata: Metadata = {
  title: "OpenKline Terminal",
};

export default function TerminalPage() {
  return <TerminalClient />;
}
