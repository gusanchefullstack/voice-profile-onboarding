import { requireUser } from "@/lib/api";

// Hostnames only: no IPs, no localhost, no ports. Keeps this from being used to reach internal addresses.
const HOST = /^(?!-)[a-z0-9-]{1,63}(?<!-)(\.(?!-)[a-z0-9-]{1,63}(?<!-))*\.[a-z]{2,24}$/;

async function fetchImage(url: string) {
  const res = await fetch(url, { redirect: "follow", signal: AbortSignal.timeout(4000) }).catch(() => null);
  const type = res?.headers.get("content-type") ?? "";
  if (!res?.ok || !type.startsWith("image/")) return null;
  const body = await res.arrayBuffer();
  if (body.byteLength < 100 || body.byteLength > 500_000) return null;
  return { body, type };
}

/**
 * Logo for a provider's website. Places APIs don't return logos, so use the site's own
 * apple-touch-icon (usually a clean 180px logo), else its favicon via Google's favicon service.
 */
export async function GET(req: Request) {
  const { error } = await requireUser();
  if (error) return error;
  const domain = new URL(req.url).searchParams.get("domain")?.toLowerCase().replace(/^www\./, "") ?? "";
  if (!HOST.test(domain)) return new Response(null, { status: 400 });

  const img =
    (await fetchImage(`https://${domain}/apple-touch-icon.png`)) ??
    (await fetchImage(`https://www.${domain}/apple-touch-icon.png`)) ??
    (await fetchImage(`https://www.google.com/s2/favicons?domain=${domain}&sz=128`));
  if (!img) return new Response(null, { status: 404, headers: { "Cache-Control": "public, max-age=86400" } });
  return new Response(img.body, {
    headers: { "Content-Type": img.type, "Cache-Control": "public, max-age=604800, immutable" },
  });
}
