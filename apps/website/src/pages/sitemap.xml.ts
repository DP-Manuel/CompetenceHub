import type { APIRoute } from "astro";

import { coaches } from "../data/coaches";
import { previewCities, venuePath } from "../data/venues.mjs";
import { workshopProfiles } from "../data/workshop-themes";

const site = new URL("https://competencehub.donner-partner.de");
const launch = import.meta.env.PUBLIC_LAUNCH_MODE === "true";
const routes = [
  "",
  "leistungen",
  "lifecoaching",
  "livecoaching",
  "businesscoaching",
  "mindforge",
  "unternehmen",
  "coaches",
  ...coaches
    .filter((coach) => coach.kind === "approved")
    .map((coach) => coach.profilePath),
  "ueber-uns",
  "kontakt",
  ...(launch ? workshopProfiles.flatMap(({ themes }) => themes.map(({ path }) => path)) : []),
  ...(launch && previewCities.length ? [venuePath] : []),
];

export const GET: APIRoute = () => {
  const urls = (import.meta.env.PUBLIC_REVIEW_MODE === "true" || __WEBSITE_V2_LOCAL__ ? [] : routes)
    .map((route) => {
      const path = launch && route ? `${route.replace(/\/$/, "")}/` : route;
      return `  <url><loc>${new URL(path, site).toString()}</loc></url>`;
    })
    .join("\n");
  const body = [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
    urls,
    "</urlset>",
    "",
  ].join("\n");

  return new Response(body, {
    headers: { "Content-Type": "application/xml; charset=utf-8" },
  });
};
