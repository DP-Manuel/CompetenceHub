import assert from "node:assert/strict";
import { after, test } from "node:test";
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { createServer } from "vite";
import { websiteEnvironment } from "../config/environment.mjs";
import { coachProfilesFor, featuredCoachSlugs, pausedCoachSlugs } from "../config/active-coach-publication.mjs";
import { withRetiredCoachGuards } from "../config/production-candidate-apache.mjs";

const vite = await createServer({
  configFile: false, envDir: false,
  server: { middlewareMode: true },
  optimizeDeps: { noDiscovery: true },
});
after(() => vite.close());
const { coaches } = await vite.ssrLoadModule("/src/preview/coaches.ts");
const { coaches: production, demoCoaches } = await vite.ssrLoadModule("/src/data/coaches.ts");
const { categories, topics, topicsForCategory } = await vite.ssrLoadModule("/src/preview/topics.ts");
const { offerGroups, publicElisabethOfferGroups } = await vite.ssrLoadModule("/src/preview/elisabeth-offers.ts");
const { susanneKlemm, workshops, qualifications } = await vite.ssrLoadModule("/src/preview/susanne-klemm.ts");
const { guelcanOfferFamilies } = await vite.ssrLoadModule("/src/preview/guelcan-offers.ts");
const { goranOffer } = await vite.ssrLoadModule("/src/preview/goran-offers.ts");
const { historicalCoaches } = await vite.ssrLoadModule("/src/preview/historical-coaches.ts");
const { publicOfferKeywords } = await vite.ssrLoadModule("/src/preview/coach-discovery.ts");
const { coachRequestMailto } = await vite.ssrLoadModule("/src/preview/request-links.ts");
const { finderEntries } = await vite.ssrLoadModule("/src/preview/offering-finder-data.ts");
const { filterFinder, finderCoachFromQuery, emptyFinderSelection, finderFormats, finderAudiences, finderDuration } = await vite.ssrLoadModule("/src/preview/offering-finder-model.ts");
const slugs = ["elisabeth-schwabauer", "goran-celic",
  "guelcan-elmas-brandes", "stefanie-becker", "wegner-ney", "susanne-klemm"];

test("one validated mode controls host, base and artifact, rejecting legacy drift", () => {
  assert.equal(websiteEnvironment({}).mode, "production");
  assert.equal(websiteEnvironment({ WEBSITE_ENV: "preview" }).base, "/CompetenceHub");
  for (const mode of ["", "staging", "PREVIEW"]) {
    assert.throws(() => websiteEnvironment({ WEBSITE_ENV: mode }));
  }
  assert.throws(() => websiteEnvironment({ PUBLIC_REVIEW_MODE: "true" }));
  assert.throws(() => websiteEnvironment({ WEBSITE_ENV: "preview", GITHUB_PAGES_REVIEW: "false" }));
  assert.throws(() => websiteEnvironment({ WEBSITE_ENV: "preview", PUBLIC_REVIEW_MODE: "false" }));
  const candidate = websiteEnvironment({ WEBSITE_ENV: "production-candidate" });
  assert.deepEqual(candidate, {
    mode: "production-candidate", preview: false, launch: true, productionCandidate: true,
    site: "https://competencehub.donner-partner.de", base: "/", outDir: "./dist-production-candidate",
  });
  assert.equal(websiteEnvironment({ WEBSITE_ENV: "preview" }).launch, true);
  assert.equal(websiteEnvironment({}).launch, false);
  for (const [key, value] of Object.entries({
    PUBLIC_LAUNCH_MODE: "true", PUBLIC_REVIEW_MODE: "true", GITHUB_PAGES_REVIEW: "true",
    WEBSITE_PORTAL_URL: "https://example.invalid/portal/", WEBSITE_PORTAL_DESIGN_PREVIEW: "true",
    COACH_PROJECTION_FILE: "unused.json", COACH_PROJECTION_ASSET_ROOT: "unused",
  })) {
    assert.throws(() => websiteEnvironment({ WEBSITE_ENV: "production-candidate", [key]: value }), Error, key);
  }
});
test("launch wave is separate from the production portfolio; Hupp and demo sources are retained", () => {
  const expected = ["christian-galvano", "manuela-rodriguez", ...slugs].sort();
  assert.deepEqual(coachProfilesFor("production").map(({ slug }) => slug).sort(), expected);
  assert.deepEqual(coachProfilesFor("preview").map(({ slug }) => slug), ["christian-galvano", "manuela-rodriguez"]);
  assert.deepEqual(coachProfilesFor("production-candidate"), coachProfilesFor("preview"));
  assert.throws(() => coachProfilesFor("production-candidate", ["christian-galvano"]));
  assert.throws(() => coachProfilesFor("production-candidate", ["christian-galvano", "guelcan-elmas-brandes"]));
  assert.deepEqual(featuredCoachSlugs, ["christian-galvano", "manuela-rodriguez"]);
  assert.deepEqual(coaches.map((coach) => coach.profilePath.split("/")[1]).sort(), expected);
  assert.deepEqual(production.filter((coach) => coach.kind === "approved"), coaches);
  assert.deepEqual(pausedCoachSlugs, ["carolin-hupp"]);
  assert.ok(historicalCoaches.some((coach) => coach.profilePath === "coaches/carolin-hupp"));
  assert.equal(new Set(coaches.map((coach) => coach.profilePath)).size, coaches.length);
  assert.ok(coaches.every((coach) => coach.kind === "approved"));
  assert.equal(demoCoaches.length, 6);
  for (const blocked of ["carolin-hupp", "demoprofil-01", "unknown"]) {
    assert.throws(() => coachProfilesFor("preview", [blocked]), /Unapproved or paused/);
  }
  assert.throws(() => coachProfilesFor("preview", ["manuela-rodriguez", "manuela-rodriguez"]), /Invalid/);
  assert.deepEqual(coachProfilesFor("preview", ["susanne-klemm"]).map(({ slug }) => slug), ["susanne-klemm"]);
  assert.equal(coaches.length, 8);
  assert.ok(!coaches.some((coach) => coach.profilePath === "coaches/carolin-hupp"));
});

test("candidate Apache guards cover legacy direct profile tails and portrait formats before host redirect", () => {
  const original = readFileSync(new URL("../public/.htaccess", import.meta.url), "utf8");
  const candidate = withRetiredCoachGuards(original);
  const goneRules = [...candidate.matchAll(/^  RewriteRule (\S+) - \[G,L,NC\]$/gm)];
  assert.equal(goneRules.length, 3);
  assert.ok(goneRules.every(({ index }) => index < candidate.indexOf("RewriteCond %{HTTPS}")));
  const rules = goneRules.map(([, rule]) => new RegExp(rule, "i"));
  const retired = ["carolin-hupp", ...slugs, ...Array.from({ length: 6 }, (_, i) => `demoprofil-0${i + 1}`)];
  for (const slug of retired) {
    for (const tail of ["", "/", "/index.html", ".html", "/angebote/topic/"]) {
      assert.ok(rules[0].test(`coaches/${slug.toUpperCase()}${tail}`), slug + tail);
    }
    for (const tail of ["", ".webp", ".png", ".jpg", ".jpeg"]) {
      assert.ok(rules[1].test(`images/coaches/${slug.toUpperCase()}${tail}`), slug + tail);
    }
  }
  for (const legacy of ["login", "login/", "login/coaches/index.html", "prototyp/", "prototyp/kalender/"]) {
    assert.ok(rules[2].test(legacy), legacy);
  }
  for (const live of ["coaches/", "coaches/christian-galvano/", "coaches/manuela-rodriguez/angebote/ki-kompetenz/",
    "images/coaches/manuela-rodriguez.webp", "images/team/janay-rappelt.jpg", "images/venues/wuerzburg/room-960.webp"]) {
    assert.ok(rules.every((pattern) => !pattern.test(live)), live);
  }
  assert.throws(() => withRetiredCoachGuards("missing required anchor"));
});

test("Susanne uses approved workshops and qualification scope, not inferred academic or mediation credentials", () => {
  assert.equal(susanneKlemm.profilePath, "coaches/susanne-klemm");
  assert.deepEqual(susanneKlemm.topics, ["fuehrung", "teams-konflikte", "gesundheit-praevention"]);
  assert.equal(workshops.length, 8);
  assert.equal(qualifications.length, 8);
  assert.ok(qualifications.includes("Weiterbildung „Systemische Supervision kompakt“ (44 Zeitstunden)"));
  assert.ok(!JSON.stringify({ susanneKlemm, qualifications }).match(/DGSv|Mediatorin|Diplom|M\.Sc\./));
  assert.ok(production.some((coach) => coach === susanneKlemm));
});
test("latest explicit spelling preserves the historical route; Carolin has no invented portrait", () => {
  const elisabeth = coaches.find((coach) => coach.profilePath === "coaches/elisabeth-schwabauer");
  assert.equal(elisabeth.name, "Frau Elisabeth Schwabauer");
  assert.ok(!JSON.stringify(coaches).includes("Schabbauer"));
  assert.ok(!coaches.some((coach) => coach.profilePath === "coaches/carolin-hupp"));
});
test("three real categories, unique canonical topics, computed All and many-to-many membership", () => {
  assert.deepEqual(categories.map((category) => category.id),
    ["personalentwicklung", "persoenlichkeitsentwicklung", "karrierecoaching"]);
  assert.equal(new Set(topics.map((topic) => topic.id)).size, topics.length);
  assert.deepEqual(topicsForCategory("all"), topics);
  for (const topic of topics) {
    assert.ok(topic.categories.length > 0);
    assert.equal(new Set(topic.categories).size, topic.categories.length);
    assert.ok(topic.categories.every((id) => categories.some((category) => category.id === id)));
  }
  const health = topics.find((topic) => topic.id === "gesundheit-praevention");
  assert.ok(health.categories.includes("personalentwicklung"));
  assert.ok(health.categories.includes("persoenlichkeitsentwicklung"));
  assert.ok(topicsForCategory("personalentwicklung").includes(health));
  assert.ok(topicsForCategory("persoenlichkeitsentwicklung").includes(health));
});
test("Coach topics reference canonical themes; Mediation remains qualification-gated", () => {
  for (const coach of coaches) assert.ok(coach.topics.every((id) => topics.some((topic) => topic.id === id)));
  assert.ok(coaches.every((coach) => !coach.topics.includes("mediation")));
});
test("supplied offers remain four separate formats with exactly 3/7/5/2 titles", () => {
  assert.deepEqual(offerGroups.map((group) => group.offers.length), [3, 7, 5, 2]);
  assert.equal(offerGroups[0].offers[1], "Positive Leadership – Mitarbeiter stärken und Potenziale entfalten");
  assert.equal(offerGroups[2].offers[4], "Kurzanalyse im Team (KiT)");
  assert.deepEqual(offerGroups[3].offers, ["Coaching", "Psychotherapie (HeilprG)"]);
  assert.deepEqual(publicElisabethOfferGroups.map((group) => group.offers.length), [3, 7, 5, 1]);
});
test("all five restored portrait bytes match approved Git snapshot 53a89a8", () => {
  const blobs = {
    "elisabeth-schwabauer.webp": "86a1e3047d1e7bfcbe3473816b57d906ff348ced",
    "goran-celic.png": "adbcd760a9aa7d3abb242af9979ea8ac45b34032",
    "guelcan-elmas-brandes.png": "971aacc0c4ca119e601126adcec8126f4efe0847",
    "stefanie-becker.webp": "cb22ac2450f56a273b8849f47db8915076b6323c",
    "wegner-ney.jpg": "a48c43610caefc4c5b0e2dd71756f78ca30d542e",
  };
  for (const [file, blob] of Object.entries(blobs)) {
    const path = fileURLToPath(new URL(`../src/preview/portraits/${file}`, import.meta.url));
    assert.equal(execFileSync("git", ["hash-object", path], { encoding: "utf8" }).trim(), blob);
  }
});
test("the six scoped active templates have normal production canonicals, not preview canonicals", () => {
  for (const slug of slugs) {
    const source = readFileSync(new URL(`../src/preview/profiles/${slug}.astro`, import.meta.url), "utf8");
    assert.match(source, /canonical=\{import.meta.env.PUBLIC_REVIEW_MODE !== "true"\}/);
    assert.match(source, new RegExp(`data-coach-profile="${slug}"`));
  }
});

test("Guelcan approved short copy keeps three families, five formats and five non-bookable options", () => {
  assert.deepEqual(guelcanOfferFamilies.map((family) => family.key), [
    "family/business-balance", "family/gesundheit-im-unternehmensalltag", "family/konfliktklaerung-teamreflexion",
  ]);
  assert.deepEqual(guelcanOfferFamilies.map((family) => family.formats.length), [2, 1, 2]);
  assert.deepEqual(guelcanOfferFamilies.map((family) => family.options.length), [1, 4, 0]);
  assert.equal(new Set(guelcanOfferFamilies.flatMap((family) => family.formats.map((format) => format.key))).size, 5);
  assert.ok(guelcanOfferFamilies.every((family) => family.boundary.length > 60));
  assert.match(guelcanOfferFamilies[2].boundary, /keine Mediation.*Supervision.*Rechtsberatung/);
  assert.match(guelcanOfferFamilies[1].boundary, /keine ärztliche Behandlung.*Diagnostik.*Ernährungstherapie/);
  const series = guelcanOfferFamilies[2].formats[1];
  assert.equal(series.title, "Reflexionsreihe");
  assert.ok(!/\d/.test(series.detail), "unknown duration/frequency must not be invented");
  assert.ok(!JSON.stringify(guelcanOfferFamilies).match(/https?:|€|\bEUR\b|2026-|bookable/));
  assert.ok(production.some((coach) => coach.profilePath === "coaches/guelcan-elmas-brandes" && coach.kind === "approved"));
});

test("discovery uses only approved public active offers, never the held Becker or psychotherapy candidates", () => {
  assert.ok(publicOfferKeywords("coaches/elisabeth-schwabauer").includes("Positive Leadership – Mitarbeiter stärken und Potenziale entfalten"));
  assert.ok(!publicOfferKeywords("coaches/elisabeth-schwabauer").includes("Psychotherapie (HeilprG)"));
  assert.deepEqual(publicOfferKeywords("coaches/susanne-klemm"), workshops);
  assert.ok(publicOfferKeywords("coaches/guelcan-elmas-brandes").includes("Business & Balance"));
  assert.deepEqual(publicOfferKeywords("coaches/stefanie-becker"), []);
  assert.deepEqual(publicOfferKeywords("coaches/unknown"), []);
});

test("request links retain Coach/format context as an encoded mail draft, with no submission endpoint", () => {
  const coach = "Frau Gülcan Elmas-Brandes";
  const offering = "Business & Balance · 6-Wochen-Vertiefungsprogramm";
  const link = new URL(coachRequestMailto(coach, offering));
  assert.equal(link.protocol, "mailto:");
  assert.equal(link.pathname, "competencehub@donner-partner.de");
  assert.equal(link.searchParams.get("subject"), `Anfrage: ${offering} · ${coach}`);
  assert.match(link.searchParams.get("body"), /Angebot \/ Format: Business & Balance/);
  assert.ok(link.searchParams.get("body").includes(coach));
  assert.equal(new URL(coachRequestMailto(coach)).searchParams.get("subject"), `Coaching-Anfrage: ${coach}`);
  assert.ok(!link.href.includes("undefined"));
});

test("finder includes exactly 28 approved entries and 33 formats from the four scoped offering sources", () => {
  assert.equal(finderEntries.length, 28);
  assert.equal(finderEntries.flatMap((entry) => entry.formats).length, 33);
  assert.deepEqual([...new Set(finderEntries.map((entry) => entry.coach.profilePath))].sort(), [
    "coaches/elisabeth-schwabauer", "coaches/goran-celic", "coaches/guelcan-elmas-brandes", "coaches/susanne-klemm",
  ]);
  const titles = finderEntries.flatMap((entry) => entry.formats.map((format) => format.title));
  assert.deepEqual(titles, [...guelcanOfferFamilies.flatMap((family) => family.formats.map((format) => format.title)),
    ...goranOffer.formats.map((format) => format.title),
    ...offerGroups.flatMap((group) => group.offers).filter((title) => title !== "Psychotherapie (HeilprG)"), ...workshops]);
  assert.equal(new Set(finderEntries.map((entry) => entry.id)).size, 28);
  assert.equal(new Set(finderEntries.flatMap((entry) => entry.formats.map((format) => format.id))).size, 33);
});

test("finder keeps families together and optional variants out of standalone offer counts", () => {
  for (const family of guelcanOfferFamilies) {
    const entry = finderEntries.find((item) => item.id === family.key);
    assert.equal(entry.title, family.title);
    assert.deepEqual(entry.options, family.options);
    assert.deepEqual(entry.formats.map((format) => format.id), family.formats.map((format) => format.key));
    assert.ok(entry.options.every((option) => !finderEntries.some((item) => item.title === option)));
  }
});

test("finder metadata uses existing canonical topics, accepted public formats, and approved profile routes", () => {
  for (const entry of finderEntries) {
    assert.ok(coaches.some((coach) => coach.profilePath === entry.coach.profilePath && coach.name === entry.coach.name));
    for (const format of entry.formats) {
      assert.ok(finderFormats.some((item) => item.id === format.kind));
      assert.ok(format.topics.length > 0 && format.topics.every((id) => topics.some((topic) => topic.id === id)));
      assert.ok(format.audiences.every((id) => finderAudiences.some((audience) => audience.id === id)));
      assert.ok(!format.topics.includes("mediation"));
      for (const topic of topics.filter(({ id }) => format.topics.includes(id))) {
        for (const category of topic.categories) {
          const result = filterFinder(finderEntries, { ...emptyFinderSelection(), category,
            topics: [topic.id], coach: entry.coach.profilePath, format: format.kind });
          assert.ok(result.some((match) => match.entry.id === entry.id
            && match.formats.some(({ id }) => id === format.id)), `${topic.id} / ${category} / ${format.id}`);
        }
      }
    }
  }
  assert.ok(finderEntries.some((entry) => entry.formats.some((format) => format.topics.length > 1)));
});

test("finder filters combine audience, category, OR-topics, format and accent-insensitive terms", () => {
  const select = (change) => filterFinder(finderEntries, { ...emptyFinderSelection(), ...change });
  assert.equal(select({}).length, 28);
  assert.deepEqual(select({ audience: "entrepreneurs", format: "program", topics: ["gesundheit-praevention"], category: "personalentwicklung", query: "Gulcan Balance" }).map((match) => match.entry.id), ["family/business-balance"]);
  assert.equal(select({ query: "Klemm", format: "workshop" }).length, 8);
  assert.equal(select({ format: "lecture" }).length, 4);
  const either = select({ topics: ["teams-konflikte", "gesundheit-praevention"] });
  assert.ok(either.length > select({ topics: ["teams-konflikte"] }).length);
  assert.equal(select({ query: "unbekanntxyz" }).length, 0);
  assert.equal(select({ audience: "private" }).length, 0, "no private audience may be invented from an approved biography");
  assert.equal(select({ topics: ["mediation"] }).length, 0);
  assert.equal(select({ query: '<img src=x onerror="alert(1)">' }).length, 0);
});

test("Rhetorik & Vertrieb finds Celic's existing formats by topic, category and compatible filters", () => {
  const select = (change) => filterFinder(finderEntries, {
    ...emptyFinderSelection(), topics: ["rhetorik-vertrieb"], ...change,
  });
  assert.deepEqual(select({}).map(({ entry }) => entry.coach.profilePath), ["coaches/goran-celic"]);
  for (const category of categories) {
    const [match] = select({ category: category.id, audience: "companies", format: "workshop", query: "Celic" });
    assert.deepEqual(match.formats.map(({ title }) => title), ["Workshop"]);
  }
  assert.deepEqual(select({ format: "program" }), []);
  assert.deepEqual(select({ coach: "coaches/susanne-klemm" }), []);
  assert.deepEqual(select({ audience: "private" }), []);
});

test("finder never cross-matches different sibling formats and returns only matching formats", () => {
  const source = structuredClone(finderEntries[0]);
  source.formats[0].audiences = ["leaders"];
  source.formats[0].topics = ["fuehrung"];
  source.formats[1].audiences = ["companies"];
  source.formats[1].topics = ["gesundheit-praevention"];
  const mismatch = filterFinder([source], { ...emptyFinderSelection(), audience: "leaders", format: "program" });
  assert.equal(mismatch.length, 0);
  const program = filterFinder(finderEntries, { ...emptyFinderSelection(), format: "program" });
  assert.deepEqual(program[0].formats.map((format) => format.id), ["business-balance/six-weeks"]);
});

test("finder Coach selection intersects other filters and preserves the public catalogue", () => {
  const selected = { ...emptyFinderSelection(), coach: "coaches/susanne-klemm" };
  assert.equal(filterFinder(finderEntries, selected).length, 8);
  assert.ok(filterFinder(finderEntries, selected).every(({ entry }) => entry.coach.profilePath === selected.coach));
  assert.equal(filterFinder(finderEntries, { ...selected, query: "Gülcan" }).length, 0);
  assert.equal(filterFinder(finderEntries, { ...selected, coach: "coaches/unknown" }).length, 0);
  assert.equal(filterFinder(finderEntries, emptyFinderSelection()).length, 28);
});

test("finder navigation accepts public Coach slugs only, not injected or unknown query text", () => {
  assert.equal(finderCoachFromQuery(finderEntries, "?coach=susanne-klemm"), "coaches/susanne-klemm");
  assert.equal(finderCoachFromQuery(finderEntries, "?coach=elisabeth-schwabauer"), "coaches/elisabeth-schwabauer");
  for (const search of ["", "?coach=unknown", "?coach=stefanie-becker", "?coach=../../portal", "?coach=%3Cscript%3E", "?query=private-customer"]) {
    assert.equal(finderCoachFromQuery(finderEntries, search), "all");
  }
});

test("finder exposes only public fields and preserves unknown duration and clinical boundaries", () => {
  const serialized = JSON.stringify(finderEntries);
  assert.ok(!/source_path|source_key|evidence|revision_id|coach_uuid|review_required|\.pdf|\.docx|password|token|€|\bEUR\b|2026-/i.test(serialized));
  for (const entry of finderEntries) {
    assert.deepEqual(Object.keys(entry).sort(), ["boundaries", "coach", "description", "formats", "id", "options", "title"]);
    assert.ok(!/stefanie|becker/.test(entry.id));
  }
  const elisabeth = finderEntries.filter((entry) => entry.coach.profilePath.endsWith("elisabeth-schwabauer"));
  assert.ok(elisabeth.every((entry) => entry.formats.every((format) => format.duration === null)));
  assert.ok(elisabeth.every((entry) => entry.boundaries.some((text) => text.includes("keine Psychotherapie"))));
  const conflict = finderEntries.find((entry) => entry.id === "family/konfliktklaerung-teamreflexion");
  assert.ok(conflict.boundaries.some((text) => text.includes("keine Mediation")));
  assert.equal(conflict.formats[1].duration, null);
  assert.equal(finderDuration(null), "Rahmen nach Abstimmung");
  assert.equal(finderDuration({ minutes: 240 }), "240 Minuten");
  assert.equal(finderDuration({ weeks: 6, sessions_per_week: 1, session_minutes: 60 }), "6 Wochen · 1 Termin/Woche · 60 Minuten je Termin");
});
