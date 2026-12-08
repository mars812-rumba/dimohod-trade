import { unstable_cache } from "next/cache";
import { getProduct } from "./api";
import { homeProduct, homeProductSlugs } from "./homeProducts";

const getHomeProduct = unstable_cache(
  async (slug: string) => homeProduct(await getProduct(slug)),
  ["home-product-showcase-sku-v2"],
  { revalidate: 300 },
);

export async function getHomeProducts() {
  const products = await Promise.all(homeProductSlugs.map(slug => getHomeProduct(slug).catch(() => {
    console.warn(`Home product unavailable: ${slug}`);
    return null;
  })));
  return products.filter(product => product !== null);
}
