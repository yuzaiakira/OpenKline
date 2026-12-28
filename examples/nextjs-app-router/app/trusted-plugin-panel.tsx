"use client";

import { useEffect, useState } from "react";
import type { Chart } from "openkline";
import { examplePlugin } from "./example-plugin";
import styles from "./trusted-plugin-panel.module.css";

const trustedPlugins = [examplePlugin];

/** Installs only first-party plugin definitions supplied by the host bundle. */
export function TrustedPluginPanel({ chart, generation = 0 }: { readonly chart: Chart | null; readonly generation?: number }) {
  const [installedIds, setInstalledIds] = useState<readonly string[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [commands, setCommands] = useState<readonly string[]>([]);

  const refresh = (): void => {
    if (chart === null) {
      setInstalledIds([]);
      setCommands([]);
      return;
    }
    setInstalledIds(chart.getPlugins().map((plugin) => plugin.id));
    setCommands(chart.getCommands().map((command) => command.id));
  };

  useEffect(() => { refresh(); }, [chart, generation]);

  const install = (id: string): void => {
    if (chart === null) return;
    const definition = trustedPlugins.find((plugin) => plugin.metadata.id === id);
    if (definition === undefined) return;
    try {
      chart.installPlugin(definition);
      setError(null);
      setNotice(`${definition.metadata.name} installed on the active chart.`);
      refresh();
    } catch (cause) {
      setNotice(null);
      setError(cause instanceof Error ? cause.message : String(cause));
    }
  };

  const remove = (id: string): void => {
    if (chart === null) return;
    try {
      chart.uninstallPlugin(id);
      setError(null);
      setNotice("Plugin removed from the active chart.");
      refresh();
    } catch (cause) {
      setNotice(null);
      setError(cause instanceof Error ? cause.message : String(cause));
    }
  };

  return <div className={styles.panel}>
    <p className={styles.scope}>Trusted definitions bundled by this host · scoped to the active chart.</p>
    {trustedPlugins.map((plugin) => {
      const active = installedIds.includes(plugin.metadata.id);
      return <article className={styles.plugin} key={plugin.metadata.id}>
        <div><strong>{plugin.metadata.name}</strong><small>{plugin.metadata.id} · v{plugin.metadata.version} · API {plugin.metadata.apiVersion}</small></div>
        <span className={active ? styles.active : styles.inactive}>{active ? "Installed" : "Available"}</span>
        <button type="button" disabled={chart === null} onClick={() => active ? remove(plugin.metadata.id) : install(plugin.metadata.id)}>{active ? "Remove" : "Install"}</button>
        {active ? <div className={styles.state}>Status: active · state {JSON.stringify(chart?.getPluginState(plugin.metadata.id) ?? {})}</div> : null}
      </article>;
    })}
    {commands.length > 0 ? <div className={styles.commands}><strong>Registered commands</strong>{commands.map((command) => <code key={command}>{command}</code>)}<button type="button" disabled={chart === null || !commands.includes("example.nextjs.reset")} onClick={() => { try { void chart?.executeCommand("example.nextjs.reset"); setError(null); setNotice("Example command completed."); } catch (cause) { setError(cause instanceof Error ? cause.message : String(cause)); } }}>Run example command</button></div> : <small className={styles.empty}>No plugin commands on this chart.</small>}
    {error === null ? null : <p className={styles.error} role="alert">{error}</p>}
    {notice === null ? null : <p className={styles.notice} role="status">{notice}</p>}
  </div>;
}
