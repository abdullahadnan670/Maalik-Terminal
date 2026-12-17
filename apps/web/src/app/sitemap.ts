import type { MetadataRoute } from "next";
import { getApiUrl } from "@/lib/api-url";

type SitemapPage = {
  items: Array<{ id: string; updatedAt: string }>;
  nextCursor: string | null;
};

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const siteUrl = process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000";
  const entries: MetadataRoute.Sitemap = [
    { url: siteUrl, changeFrequency: "daily", priority: 1 },
    { url: `${siteUrl}/search`, changeFrequency: "daily", priority: 0.8 },
    { url: `${siteUrl}/services`, changeFrequency: "weekly", priority: 0.8 },
  ];

  const seoCategories = ["electrician", "plumber", "shifting", "renovation", "interior-design"];
  const seoSectors = ["f-6", "f-10", "f-11", "g-11", "g-13", "e-11", "dha", "bahria-town"];
  for (const category of seoCategories) {
    for (const sector of seoSectors) {
      entries.push({
        url: `${siteUrl}/services/${category}/${sector}`,
        changeFrequency: "weekly",
        priority: 0.6,
      });
    }
  }
  let cursor: string | null = null;

  for (let pageNumber = 0; pageNumber < 1000; pageNumber += 1) {
    const url = new URL(getApiUrl("/properties/public/sitemap"));
    url.searchParams.set("limit", "50");
    if (cursor) url.searchParams.set("cursor", cursor);
    const response = await fetch(url, { cache: "no-store" });
    if (!response.ok) throw new Error("Published property sitemap could not be loaded");
    const page = (await response.json()) as SitemapPage;

    entries.push(
      ...page.items.map((property) => ({
        url: `${siteUrl}/properties/${property.id}`,
        lastModified: new Date(property.updatedAt),
        changeFrequency: "weekly" as const,
        priority: 0.7,
      })),
    );
    if (!page.nextCursor) break;
    cursor = page.nextCursor;
  }

  return entries;
}
