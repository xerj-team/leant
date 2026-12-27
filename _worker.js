// Cloudflare Pages edge router for leant.org
const ALIAS_HOSTS = new Set([
  "www.leant.org",
  "leant.xerj.org",
  "lean-t.xerj.org",
  "leane.xerj.org",
  "lean-e.xerj.org",
  "lean.xerj.org",
  "xerj-lean-e.pages.dev",
]);

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (ALIAS_HOSTS.has(url.hostname)) {
      url.hostname = "leant.org";
      url.protocol = "https:";
      url.port = "";
      return Response.redirect(url.toString(), 301);
    }

    const p = url.pathname;
    if (p === "/favicon.ico") {
      return Response.redirect(new URL("/favicon.svg", url.origin).toString(), 302);
    }
    if (p === "/manifest.json") {
      return Response.redirect(new URL("/manifest.webmanifest", url.origin).toString(), 301);
    }

    const res = await env.ASSETS.fetch(request);
    const out = new Response(res.body, { status: res.status, statusText: res.statusText, headers: res.headers });
    out.headers.set("Access-Control-Allow-Origin", "*");
    out.headers.set("Access-Control-Allow-Methods", "GET, HEAD, OPTIONS");
    out.headers.set("X-Content-Type-Options", "nosniff");
    out.headers.set("Vary", "Accept");

    if (p === "/" || p === "/index.html") {
      out.headers.set(
        "Link",
        '</llms.txt>; rel="alternate"; type="text/plain", </index.md>; rel="alternate"; type="text/markdown", </sitemap.xml>; rel="sitemap"; type="application/xml"'
      );
    } else if (p === "/index.md" || p.endsWith(".md")) {
      out.headers.set("Content-Type", "text/markdown; charset=utf-8");
    } else if (p === "/llms.txt" || p === "/dist/SHA256SUMS" || p.endsWith(".d.ts") || p.endsWith(".rs") || p.endsWith(".py") || p.endsWith(".go")) {
      out.headers.set("Content-Type", "text/plain; charset=utf-8");
    } else if (p === "/manifest.webmanifest") {
      out.headers.set("Content-Type", "application/manifest+json; charset=utf-8");
    } else if (p.endsWith(".mjs")) {
      out.headers.set("Content-Type", "application/javascript; charset=utf-8");
    } else if (p.startsWith("/dist/") && p.endsWith(".tar.gz")) {
      out.headers.set("Content-Type", "application/gzip");
      out.headers.set("Cache-Control", "public, max-age=86400");
    }
    return out;
  },
};
