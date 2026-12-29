import { useEffect, useMemo, useState, type JSX } from "react";
import { docsBase } from "./site-data";

interface ApiMember {
  readonly name: string;
  readonly optional: boolean;
  readonly type: string;
  readonly signatures: readonly string[];
  readonly description: string;
  readonly deprecated: boolean;
}

interface ApiEntry {
  readonly name: string;
  readonly kind: string;
  readonly type: string;
  readonly signatures: readonly string[];
  readonly description: string;
  readonly deprecated: boolean;
  readonly source: string;
  readonly members: readonly ApiMember[];
}

interface ApiDocument {
  readonly schemaVersion: number;
  readonly entry: string;
  readonly exportCount: number;
  readonly exports: readonly ApiEntry[];
}

export default function ApiReference(): JSX.Element {
  const [document, setDocument] = useState<ApiDocument | null>(null);
  const [failure, setFailure] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [kind, setKind] = useState("all");
  const [showAll, setShowAll] = useState(false);

  useEffect(() => {
    let active = true;
    void fetch(`${docsBase}api-reference.json`, { cache: "no-cache" })
      .then(async (response) => {
        if (!response.ok) throw new Error(`API reference request returned HTTP ${response.status}`);
        return await response.json() as ApiDocument;
      })
      .then((value) => { if (active) setDocument(value); })
      .catch((error: unknown) => { if (active) setFailure(error instanceof Error ? error.message : String(error)); });
    return () => { active = false; };
  }, []);

  const kinds = useMemo(() => [...new Set(document?.exports.map((entry) => entry.kind) ?? [])].sort(), [document]);
  const filtered = useMemo(() => {
    if (document === null) return [];
    const needle = query.trim().toLocaleLowerCase();
    return document.exports.filter((entry) => (kind === "all" || entry.kind === kind)
      && (needle.length === 0 || `${entry.name} ${entry.kind} ${entry.description} ${entry.source} ${entry.type}`.toLocaleLowerCase().includes(needle)))
      .slice(0, showAll ? 250 : 60);
  }, [document, kind, query, showAll]);

  if (failure !== null) return <section className="state-card error-state"><h2>API reference unavailable</h2><p>{failure}</p><button className="secondary-button" onClick={() => window.location.reload()}>Reload reference</button></section>;
  if (document === null) return <div className="loading-state" role="status"><span className="spinner" />Generating the public API index…</div>;

  return <section className="api-reference" aria-label="Public Core API reference">
    <div className="api-summary"><span className="status-dot" />Generated from <code>src/index.ts</code><strong>{document.exportCount.toLocaleString()} public exports</strong></div>
    <div className="api-controls"><label className="search-field"><span aria-hidden="true">⌕</span><input aria-label="Search public API" placeholder="Search names, signatures, descriptions" value={query} onChange={(event) => { setQuery(event.target.value); setShowAll(false); }} /></label><label className="select-control"><span>Kind</span><select value={kind} onChange={(event) => { setKind(event.target.value); setShowAll(false); }}><option value="all">All public API</option>{kinds.map((entry) => <option key={entry} value={entry}>{entry}</option>)}</select></label></div>
    <p className="result-count" aria-live="polite">Showing {filtered.length} of {document.exportCount.toLocaleString()} exports{query.length > 0 ? ` matching “${query}”` : ""}.</p>
    <div className="api-list">{filtered.map((entry) => <details className="api-entry" key={entry.name} id={`api-${entry.name}`}><summary><span className="api-kind">{entry.kind}</span><code>{entry.name}</code>{entry.deprecated ? <span className="api-deprecated">Deprecated</span> : null}<span className="summary-chevron" aria-hidden="true">⌄</span></summary><div className="api-entry-body"><p>{entry.description || "Public declaration exported from the Core package root."}</p><p className="api-source">Declaration source: <code dir="ltr">{entry.source}</code></p>{entry.signatures.map((signature, index) => <pre className="api-signature" dir="ltr" key={index}><code>{signature}</code></pre>)}{entry.signatures.length === 0 ? <pre className="api-signature" dir="ltr"><code>{entry.type}</code></pre> : null}{entry.members.length > 0 ? <div className="api-members"><h4>Public members</h4>{entry.members.map((member) => <details className="api-member" key={member.name}><summary><code>{member.name}{member.optional ? "?" : ""}</code>{member.deprecated ? <span className="api-deprecated">Deprecated</span> : null}</summary>{member.description ? <p>{member.description}</p> : null}{member.signatures.map((signature, index) => <pre className="api-signature" dir="ltr" key={index}><code>{signature}</code></pre>)}{member.signatures.length === 0 ? <pre className="api-signature" dir="ltr"><code>{member.type}</code></pre> : null}</details>)}</div> : null}</div></details>)}</div>
    {filtered.length === 60 && !showAll ? <button className="show-more" onClick={() => setShowAll(true)}>Show more results</button> : null}
    {filtered.length === 0 ? <div className="state-card"><h2>No public API matches</h2><p>Try a shorter name or clear the kind filter.</p><button className="secondary-button" onClick={() => { setQuery(""); setKind("all"); }}>Clear filters</button></div> : null}
  </section>;
}
