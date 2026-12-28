import { createReadStream, statSync } from "node:fs";
import { createServer } from "node:http";
import { extname, resolve, sep } from "node:path";

const root = process.cwd();
const server = createServer((request, response) => {
  const pathname = new URL(request.url ?? "/", "http://localhost").pathname;
  const file = resolve(root, pathname === "/" ? "index.html" : `.${decodeURIComponent(pathname)}`);
  if (!file.startsWith(`${root}${sep}`) || !statSafe(file)) { response.writeHead(404).end(); return; }
  const extension = extname(file);
  response.writeHead(200, { "content-type": extension === ".js" ? "text/javascript" : extension === ".css" ? "text/css" : "text/html" });
  createReadStream(file).pipe(response);
});
server.listen(4200, "127.0.0.1", () => console.log("Vanilla example: http://127.0.0.1:4200"));

function statSafe(path) { try { return statSync(path).isFile(); } catch { return false; } }
