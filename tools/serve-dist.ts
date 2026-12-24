// Serves dist/client the way S3 + CloudFront will: folder URLs resolve to index.html and
// unknown URLs get 404.html with status 404. The e2e tests run against this.
import { createReadStream, existsSync } from "node:fs"
import { createServer } from "node:http"
import { extname, join, normalize } from "node:path"

const ROOT = join(import.meta.dirname, "../dist/client")
const PORT = 4173
const MIME: Record<string, string> = {
  ".css": "text/css",
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript",
  ".json": "application/json",
  ".svg": "image/svg+xml",
  ".woff2": "font/woff2",
}

function resolveFile(pathname: string) {
  if (pathname.endsWith("/")) return `${pathname}index.html`
  return extname(pathname) ? pathname : `${pathname}/index.html`
}

createServer((req, res) => {
  const { pathname } = new URL(req.url ?? "/", "http://localhost")
  const file = join(ROOT, normalize(resolveFile(pathname)))
  const found = existsSync(file)
  const served = found ? file : join(ROOT, "404.html")
  res.writeHead(found ? 200 : 404, {
    "content-type": MIME[extname(served)] ?? "application/octet-stream",
  })
  createReadStream(served).pipe(res)
}).listen(PORT, () => console.log(`http://localhost:${PORT}`))
