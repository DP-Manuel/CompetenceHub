import { readFile, rm, writeFile } from "node:fs/promises";
import { approvedCoachProfiles, coachProfilesFor, pausedCoachSlugs } from "./active-coach-publication.mjs";

export const retiredCoachSlugs = Object.freeze([
  ...pausedCoachSlugs,
  ...approvedCoachProfiles.filter((profile) => !coachProfilesFor("production-candidate").includes(profile))
    .map(({ slug }) => slug),
]);

export function withRetiredCoachGuards(config) {
  const anchor = "  RewriteEngine On\n";
  const normalized = config.replaceAll("\r\n", "\n");
  if (normalized.split(anchor).length !== 2) throw new Error("Missing or ambiguous Apache rewrite anchor");
  if (retiredCoachSlugs.some((slug) => !/^[a-z0-9-]+$/.test(slug))) {
    throw new Error("Invalid retired Coach route");
  }
  const retired = `(?:${retiredCoachSlugs.join("|")}|demoprofil-0[1-6])`;
  return normalized.replace(anchor, () => anchor + [
    "  # Block retired profiles and portraits before redirecting legacy hosts.",
    `  RewriteRule ^coaches/${retired}(?:[./]|$) - [G,L,NC]`,
    `  RewriteRule ^images/coaches/${retired}(?:[./]|$) - [G,L,NC]`,
    "  RewriteRule ^(?:login|prototyp)(?:/|$) - [G,L,NC]",
    "",
  ].join("\n"));
}

export function productionCandidateApache() {
  return {
    name: "production-candidate-apache",
    hooks: {
      "astro:build:done": async ({ dir }) => {
        if (dir.href !== new URL("../dist-production-candidate/", import.meta.url).href) {
          throw new Error("Candidate cleanup requires the isolated production output directory.");
        }
        await Promise.all(["login/", "prototyp/"].map((path) =>
          rm(new URL(path, dir), { recursive: true, force: true })));
        const target = new URL(".htaccess", dir);
        await writeFile(target, withRetiredCoachGuards(await readFile(target, "utf8")));
      },
    },
  };
}
