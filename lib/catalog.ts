// Product catalog of the Gatling demo store (https://ecomm.gatling.io).
// Read from the public demo API, cached per function instance.
// Falls back to a bundled snapshot if the API is unreachable, so the demo never depends on it.

import fallback from "../data/catalog-fallback.json";

export interface Product {
  id: number;
  name: string;
  color: string;
  price: number;
  quantity: number;
  imageSrc: string;
  imageAlt: string;
}

const API = process.env.ECOMM_API_URL ?? "https://api-ecomm.gatling.io";
const TTL_MS = 10 * 60 * 1000;

let cache: { products: Product[]; at: number; source: "api" | "fallback" } | null = null;

async function fetchPage(page: number): Promise<{ products: Product[]; totalPages: number }> {
  const res = await fetch(`${API}/products?page=${page}`, { signal: AbortSignal.timeout(3000) });
  if (!res.ok) throw new Error(`catalog API returned ${res.status}`);
  return (await res.json()) as { products: Product[]; totalPages: number };
}

export async function getCatalog(): Promise<Product[]> {
  if (cache && Date.now() - cache.at < TTL_MS) return cache.products;
  try {
    const first = await fetchPage(0);
    const rest = await Promise.all(
      Array.from({ length: Math.max(first.totalPages - 1, 0) }, (_, i) => fetchPage(i + 1)),
    );
    const products = [first, ...rest].flatMap((p) => p.products);
    cache = { products, at: Date.now(), source: "api" };
  } catch {
    cache = { products: fallback as Product[], at: Date.now(), source: "fallback" };
  }
  return cache.products;
}

export function catalogSource(): string {
  return cache?.source ?? "not loaded";
}
