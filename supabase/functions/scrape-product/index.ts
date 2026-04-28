// Scrapes a product URL and extracts name, image, price, brand, dimensions, source.
// Uses Open Graph + JSON-LD parsing — no third-party API needed.
import { corsHeaders } from "https://esm.sh/@supabase/supabase-js@2.95.0/cors";

interface ScrapedProduct {
  product_name?: string;
  image_url?: string;
  price?: string;
  brand?: string;
  dimensions?: string;
  source_site?: string;
  raw_metadata?: Record<string, unknown>;
}

function pick(html: string, regex: RegExp): string | undefined {
  const m = html.match(regex);
  return m?.[1]?.trim();
}

function decodeEntities(s: string): string {
  return s
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&nbsp;/g, " ")
    .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(parseInt(n, 10)));
}

function extractMeta(html: string, prop: string): string | undefined {
  const re = new RegExp(
    `<meta[^>]+(?:property|name)=["']${prop}["'][^>]+content=["']([^"']+)["']`,
    "i",
  );
  const alt = new RegExp(
    `<meta[^>]+content=["']([^"']+)["'][^>]+(?:property|name)=["']${prop}["']`,
    "i",
  );
  return pick(html, re) ?? pick(html, alt);
}

function parseJsonLd(html: string): Record<string, unknown> | null {
  const matches = [...html.matchAll(/<script[^>]+type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi)];
  for (const m of matches) {
    try {
      const raw = m[1].trim();
      const parsed = JSON.parse(raw);
      const arr = Array.isArray(parsed) ? parsed : [parsed];
      for (const node of arr) {
        if (!node) continue;
        const t = node["@type"];
        const types = Array.isArray(t) ? t : [t];
        if (types.includes("Product")) return node;
        if (node["@graph"]) {
          for (const g of node["@graph"]) {
            const gt = g?.["@type"];
            const gts = Array.isArray(gt) ? gt : [gt];
            if (gts.includes("Product")) return g;
          }
        }
      }
    } catch (_) { /* ignore */ }
  }
  return null;
}

async function scrape(url: string): Promise<ScrapedProduct> {
  const res = await fetch(url, {
    headers: {
      "User-Agent": "Mozilla/5.0 (compatible; RoomCraftBot/1.0; +https://roomcraft.app)",
      "Accept": "text/html,application/xhtml+xml",
      "Accept-Language": "en-US,en;q=0.9",
    },
    redirect: "follow",
  });
  if (!res.ok) throw new Error(`Fetch failed: ${res.status}`);
  const html = await res.text();
  const host = new URL(url).hostname.replace(/^www\./, "");

  const ld = parseJsonLd(html);
  let product_name = ld?.name as string | undefined;
  let image_url = (Array.isArray(ld?.image) ? (ld?.image as string[])[0] : ld?.image) as string | undefined;
  let brand = (typeof ld?.brand === "object" ? (ld?.brand as { name?: string })?.name : ld?.brand) as string | undefined;
  let price: string | undefined;
  const offers = ld?.offers as Record<string, unknown> | Record<string, unknown>[] | undefined;
  if (offers) {
    const offer = Array.isArray(offers) ? offers[0] : offers;
    const p = offer?.price ?? offer?.lowPrice;
    const cur = offer?.priceCurrency as string | undefined;
    if (p) price = cur ? `${cur} ${p}` : String(p);
  }

  product_name ??= extractMeta(html, "og:title") ?? extractMeta(html, "twitter:title") ?? pick(html, /<title>([^<]+)<\/title>/i);
  image_url ??= extractMeta(html, "og:image") ?? extractMeta(html, "twitter:image");
  price ??= extractMeta(html, "product:price:amount") ?? extractMeta(html, "og:price:amount");
  brand ??= extractMeta(html, "og:brand") ?? extractMeta(html, "product:brand");

  // Dimensions: look for patterns like "W: 88" H: 35"" or "88 x 35 in"
  const dimMatch =
    html.match(/(\d+(?:\.\d+)?\s*["'']?\s*[xX×]\s*\d+(?:\.\d+)?\s*["'']?(?:\s*[xX×]\s*\d+(?:\.\d+)?\s*["'']?)?)\s*(?:in|inches|cm|mm)?/);
  const dimensions = dimMatch?.[1];

  return {
    product_name: product_name ? decodeEntities(product_name).slice(0, 200) : undefined,
    image_url,
    price: price ? String(price).slice(0, 60) : undefined,
    brand: brand ? decodeEntities(String(brand)).slice(0, 80) : undefined,
    dimensions,
    source_site: host,
    raw_metadata: { ld_found: !!ld },
  };
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });

  try {
    const { url } = await req.json();
    if (!url || typeof url !== "string") {
      return new Response(JSON.stringify({ error: "url is required" }), {
        status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }
    let normalized = url.trim();
    if (!/^https?:\/\//i.test(normalized)) normalized = "https://" + normalized;
    new URL(normalized); // validate

    const data = await scrape(normalized);
    return new Response(JSON.stringify({ success: true, data }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Unknown error";
    console.error("scrape-product error:", msg);
    return new Response(JSON.stringify({ success: false, error: msg }), {
      status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
