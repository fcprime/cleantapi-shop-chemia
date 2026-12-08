// Link previews in Telegram / Viber / Facebook for product links like /?product=21.
// Messengers don't run the site's JavaScript, so we put the product's photo,
// name and price into the page's <head> before it is sent.

const SUPABASE_URL = "https://fwjisaaorqubsjkdyidx.supabase.co";
const SUPABASE_KEY = "sb_publishable_l6bWX6LMqbeDGJGO0MmrvQ_okfxJcrm";
const SITE_NAME = "CleanTapi";

type Row = {
  id: number | string;
  name?: string | null;
  name_ru?: string | null;
  brand?: string | null;
  price?: number | string | null;
  variants?: unknown;
  image_url?: string | null;
  short_desc?: string | null;
  description?: string | null;
};

const escapeHtml = (value: string) =>
  value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");

function minPrice(row: Row) {
  let variants: unknown = row.variants;
  if (typeof variants === "string") {
    try {
      variants = JSON.parse(variants);
    } catch {
      variants = [];
    }
  }
  const prices = (Array.isArray(variants) ? variants : [])
    .map((v) => Number((v as { price?: unknown })?.price))
    .filter((n) => n > 0);
  const base = Number(row.price) || 0;
  if (!prices.length) return { price: base, several: false };
  return { price: Math.min(...prices), several: prices.length > 1 };
}

async function loadProduct(id: string): Promise<Row | null> {
  const url = `${SUPABASE_URL}/rest/v1/products?select=id,name,name_ru,brand,price,variants,image_url,short_desc,description&id=eq.${encodeURIComponent(id)}&limit=1`;
  const response = await fetch(url, {
    headers: { apikey: SUPABASE_KEY, Authorization: `Bearer ${SUPABASE_KEY}` },
  });
  if (!response.ok) return null;
  const rows = (await response.json()) as Row[];
  return Array.isArray(rows) && rows[0] ? rows[0] : null;
}

export default async (request: Request, context: { next: () => Promise<Response> }) => {
  const url = new URL(request.url);
  const id = url.searchParams.get("product");
  if (!id || !/^[\w-]{1,64}$/.test(id)) return;

  const [page, product] = await Promise.all([
    context.next(),
    loadProduct(id).catch(() => null),
  ]);
  const type = page.headers.get("content-type") || "";
  if (!product || !type.includes("text/html")) return page;

  const name = [product.brand, product.name].filter(Boolean).join(" ").trim() || SITE_NAME;
  const { price, several } = minPrice(product);
  const priceText = price ? `${several ? "від " : ""}${price} zł` : "";
  const title = priceText ? `${name} — ${priceText}` : name;
  const rawDescription = String(product.description || product.short_desc || "").replace(/\s+/g, " ").trim();
  const description =
    rawDescription.length > 200 ? `${rawDescription.slice(0, 197).trimEnd()}…` : rawDescription;
  const link = `${url.origin}/?product=${encodeURIComponent(id)}`;
  const image = product.image_url || `${url.origin}/cleantapi-logo.png`;

  const tags = [
    `<meta property="og:type" content="product"/>`,
    `<meta property="og:site_name" content="${SITE_NAME}"/>`,
    `<meta property="og:title" content="${escapeHtml(title)}"/>`,
    `<meta property="og:description" content="${escapeHtml(description)}"/>`,
    `<meta property="og:url" content="${escapeHtml(link)}"/>`,
    `<meta property="og:image" content="${escapeHtml(image)}"/>`,
    `<meta property="og:locale" content="uk_UA"/>`,
    price ? `<meta property="product:price:amount" content="${price}"/>` : "",
    price ? `<meta property="product:price:currency" content="PLN"/>` : "",
    `<meta name="twitter:card" content="summary_large_image"/>`,
    `<meta name="twitter:title" content="${escapeHtml(title)}"/>`,
    `<meta name="twitter:description" content="${escapeHtml(description)}"/>`,
    `<meta name="twitter:image" content="${escapeHtml(image)}"/>`,
    `<link rel="canonical" href="${escapeHtml(link)}"/>`,
  ].join("");

  let html = await page.text();
  html = html
    .replace(/<meta (property|name)="(og:[^"]*|twitter:[^"]*)"[^>]*>/g, "")
    .replace(/<title>[\s\S]*?<\/title>/, `<title>${escapeHtml(title)} | ${SITE_NAME}</title>`)
    .replace(/<meta name="description" content="[^"]*"\/?>/, `<meta name="description" content="${escapeHtml(description)}"/>`)
    .replace("</head>", `${tags}</head>`);

  const headers = new Headers(page.headers);
  headers.delete("content-length");
  headers.delete("etag");
  headers.set("cache-control", "public, max-age=0, must-revalidate");
  headers.set("netlify-cdn-cache-control", "public, max-age=300, stale-while-revalidate=3600");
  headers.set("netlify-vary", "query=product");
  return new Response(html, { status: page.status, headers });
};

export const config = { path: "/" };
