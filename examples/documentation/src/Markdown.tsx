import { useState, type JSX, type ReactNode } from "react";
import { resolveMarkdownTarget } from "./site-data";

export interface MarkdownHeading {
  readonly id: string;
  readonly title: string;
  readonly depth: number;
}

export function headingsOf(markdown: string): MarkdownHeading[] {
  return markdown.split("\n")
    .map((line) => /^(#{2,3})\s+(.+?)\s*#*\s*$/.exec(line))
    .filter((match): match is RegExpExecArray => match !== null)
    .map((match) => ({ id: headingId(match[2] ?? ""), title: stripInline(match[2] ?? ""), depth: match[1]?.length ?? 2 }));
}

function headingId(value: string): string {
  return value.toLocaleLowerCase().replace(/[`*]/g, "").replace(/[^\p{L}\p{N}]+/gu, "-").replace(/^-|-$/g, "");
}

function stripInline(value: string): string {
  return value.replace(/[`*_]/g, "").replace(/\[([^\]]+)\]\([^)]+\)/g, "$1").trim();
}

function highlightedCode(source: string): ReactNode[] {
  const tokens = /(\/\/[^\n]*|\/\*[\s\S]*?\*\/|"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|`(?:\\.|[^`\\])*`|\b(?:async|await|const|let|var|function|return|if|else|new|class|type|interface|export|import|from|default|extends|implements|void|true|false|null|undefined|as|readonly|public|private|try|catch|throw|for|of)\b|\b\d+(?:\.\d+)?\b)/g;
  const output: ReactNode[] = [];
  let cursor = 0;
  let match: RegExpExecArray | null;
  let key = 0;
  while ((match = tokens.exec(source)) !== null) {
    if (match.index > cursor) output.push(source.slice(cursor, match.index));
    const token = match[0];
    const kind = token.startsWith("//") || token.startsWith("/*") ? "comment" : /^["'`]/.test(token) ? "string" : /^\d/.test(token) ? "number" : "keyword";
    output.push(<span className={`token-${kind}`} key={key++}>{token}</span>);
    cursor = match.index + token.length;
  }
  if (cursor < source.length) output.push(source.slice(cursor));
  return output;
}

function CodeBlock({ source, language }: { readonly source: string; readonly language: string }): JSX.Element {
  const [copied, setCopied] = useState(false);
  async function copy(): Promise<void> {
    try {
      await navigator.clipboard.writeText(source);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1_300);
    } catch {
      const field = document.createElement("textarea");
      field.value = source;
      field.setAttribute("aria-hidden", "true");
      document.body.append(field);
      field.select();
      document.execCommand("copy");
      field.remove();
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1_300);
    }
  }
  return <div className="code-block" dir="ltr"><div className="code-meta"><span>{language || "text"}</span><button className="copy-button" onClick={() => void copy()}>{copied ? "✓ Copied" : "Copy"}</button></div><pre><code>{highlightedCode(source)}</code></pre></div>;
}

function Inline({ value, sourcePath, onNavigate }: { readonly value: string; readonly sourcePath?: string; readonly onNavigate: (path: string) => void }): JSX.Element {
  const fragments: ReactNode[] = [];
  const pattern = /(\*\*[^*]+\*\*|`[^`]+`|\[[^\]]+\]\([^)]+\))/g;
  let cursor = 0;
  let match: RegExpExecArray | null;
  let key = 0;
  while ((match = pattern.exec(value)) !== null) {
    if (match.index > cursor) fragments.push(value.slice(cursor, match.index));
    const token = match[0];
    if (token.startsWith("**")) fragments.push(<strong key={key++}>{token.slice(2, -2)}</strong>);
    else if (token.startsWith("`")) fragments.push(<code key={key++}>{token.slice(1, -1)}</code>);
    else {
      const link = /^\[([^\]]+)\]\(([^)]+)\)$/.exec(token);
      const title = link?.[1] ?? token;
      const target = resolveMarkdownTarget(link?.[2] ?? "", sourcePath);
      if (target === null) fragments.push(<span key={key++}>{title}</span>);
      else if (target.startsWith("http:") || target.startsWith("https:") || target.startsWith("mailto:")) fragments.push(<a key={key++} href={target} target="_blank" rel="noreferrer">{title}</a>);
      else if (target.startsWith("#")) fragments.push(<a key={key++} href={target}>{title}</a>);
      else fragments.push(<a key={key++} href={target} onClick={(event) => { if (event.button === 0 && !event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey) { event.preventDefault(); onNavigate(target); } }}>{title}</a>);
    }
    cursor = match.index + token.length;
  }
  if (cursor < value.length) fragments.push(value.slice(cursor));
  return <>{fragments}</>;
}

export function Markdown({ markdown, sourcePath, onNavigate }: { readonly markdown: string; readonly sourcePath?: string; readonly onNavigate: (path: string) => void }): JSX.Element {
  const lines = markdown.replace(/\r/g, "").split("\n");
  const blocks: ReactNode[] = [];
  let index = 0;
  let key = 0;
  while (index < lines.length) {
    const line = lines[index] ?? "";
    if (line.trim().length === 0) { index += 1; continue; }
    const fence = /^```([^\s`]*)\s*$/.exec(line);
    if (fence !== null) {
      const code: string[] = [];
      index += 1;
      while (index < lines.length && !/^```\s*$/.test(lines[index] ?? "")) code.push(lines[index++] ?? "");
      index += 1;
      blocks.push(<CodeBlock key={key++} source={code.join("\n")} language={fence[1] ?? ""} />);
      continue;
    }
    const heading = /^(#{1,4})\s+(.+?)\s*#*\s*$/.exec(line);
    if (heading !== null) {
      const depth = heading[1]?.length ?? 2;
      const title = heading[2] ?? "";
      const id = headingId(title);
      const content = <Inline value={title} sourcePath={sourcePath} onNavigate={onNavigate} />;
      if (depth === 1) blocks.push(<h1 key={key++} id={id}>{content}</h1>);
      else if (depth === 2) blocks.push(<h2 key={key++} id={id}>{content}</h2>);
      else if (depth === 3) blocks.push(<h3 key={key++} id={id}>{content}</h3>);
      else blocks.push(<h4 key={key++} id={id}>{content}</h4>);
      index += 1;
      continue;
    }
    if (line.startsWith("|")) {
      const rows: string[][] = [];
      while (index < lines.length && (lines[index] ?? "").startsWith("|")) {
        const row = (lines[index] ?? "").split("|").slice(1, -1).map((cell) => cell.trim());
        if (!row.every((cell) => /^:?-{2,}:?$/.test(cell))) rows.push(row);
        index += 1;
      }
      const [head, ...body] = rows;
      if (head !== undefined) blocks.push(<div className="table-wrap" key={key++}><table><thead><tr>{head.map((cell, cellIndex) => <th key={cellIndex}><Inline value={cell} sourcePath={sourcePath} onNavigate={onNavigate} /></th>)}</tr></thead><tbody>{body.map((row, rowIndex) => <tr key={rowIndex}>{row.map((cell, cellIndex) => <td key={cellIndex}><Inline value={cell} sourcePath={sourcePath} onNavigate={onNavigate} /></td>)}</tr>)}</tbody></table></div>);
      continue;
    }
    if (/^\s*[-*+]\s+/.test(line) || /^\s*\d+[.)]\s+/.test(line)) {
      const ordered = /^\s*\d+[.)]\s+/.test(line);
      const items: string[] = [];
      while (index < lines.length && (/^\s*[-*+]\s+/.test(lines[index] ?? "") || /^\s*\d+[.)]\s+/.test(lines[index] ?? ""))) {
        items.push((lines[index] ?? "").replace(/^\s*(?:[-*+]\s+|\d+[.)]\s+)/, ""));
        index += 1;
      }
      const List = ordered ? "ol" : "ul";
      blocks.push(<List key={key++}>{items.map((item, itemIndex) => <li key={itemIndex}><Inline value={item} sourcePath={sourcePath} onNavigate={onNavigate} /></li>)}</List>);
      continue;
    }
    if (line.startsWith(">")) {
      const quote: string[] = [];
      while (index < lines.length && (lines[index] ?? "").startsWith(">")) quote.push((lines[index++] ?? "").replace(/^>\s?/, ""));
      blocks.push(<blockquote key={key++}><Inline value={quote.join(" ")} sourcePath={sourcePath} onNavigate={onNavigate} /></blockquote>);
      continue;
    }
    const paragraph = [line];
    index += 1;
    while (index < lines.length && (lines[index] ?? "").trim().length > 0 && !/^#{1,4}\s|^```|^\||^\s*[-*+]\s|^\s*\d+[.)]\s|^>/.test(lines[index] ?? "")) paragraph.push(lines[index++] ?? "");
    blocks.push(<p key={key++}><Inline value={paragraph.join(" ")} sourcePath={sourcePath} onNavigate={onNavigate} /></p>);
  }
  return <article className="markdown-content">{blocks}</article>;
}
