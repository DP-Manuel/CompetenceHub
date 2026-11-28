export function websiteEnvironment(env = process.env) {
  const mode = env.WEBSITE_ENV ?? "production";
  if (!["production", "preview", "production-candidate"].includes(mode)) {
    throw new Error("WEBSITE_ENV must be production, preview or production-candidate.");
  }
  const preview = mode === "preview";
  const productionCandidate = mode === "production-candidate";
  const launch = preview || productionCandidate;
  if (env.PUBLIC_LAUNCH_MODE !== undefined) {
    throw new Error("PUBLIC_LAUNCH_MODE is derived. Use WEBSITE_ENV only.");
  }
  if (productionCandidate && (env.WEBSITE_PORTAL_URL?.trim()
    || env.WEBSITE_PORTAL_DESIGN_PREVIEW === "true"
    || env.COACH_PROJECTION_FILE !== undefined || env.COACH_PROJECTION_ASSET_ROOT !== undefined)) {
    throw new Error("The production candidate excludes Portal links and local Coach projections.");
  }
  for (const key of ["GITHUB_PAGES_REVIEW", "PUBLIC_REVIEW_MODE"]) {
    if (env[key] !== undefined && env[key] !== String(preview)) {
      throw new Error(`${key} conflicts with WEBSITE_ENV=${mode}. Use WEBSITE_ENV only.`);
    }
  }
  return Object.freeze({
    mode,
    preview,
    launch,
    productionCandidate,
    site: preview ? "https://dp-manuel.github.io" : "https://competencehub.donner-partner.de",
    base: preview ? "/CompetenceHub" : "/",
    outDir: preview ? "./dist-preview" : productionCandidate ? "./dist-production-candidate" : "./dist",
  });
}

export function portalLoginConfiguration(env = process.env, { development = false } = {}) {
  const value = env.WEBSITE_PORTAL_URL?.trim();
  let href = null;
  if (value) {
    let target;
    try { target = new URL(value); } catch { /* Report only the configuration field, not its contents. */ }
    if (!target || target.protocol !== "https:" || target.username || target.password
      || target.search || target.hash || target.pathname !== "/portal/"
      || !target.hostname.includes(".") || /^[\d.]+$/.test(target.hostname) || target.hostname.startsWith("[")
      || target.hostname.endsWith(".localhost") || target.hostname.endsWith(".local")) {
      throw new Error("WEBSITE_PORTAL_URL requires a confirmed HTTPS /portal/ address without credentials, query or fragment.");
    }
    href = target.href;
  }
  const design = !href && development && env.WEBSITE_PORTAL_DESIGN_PREVIEW === "true";
  return Object.freeze({ href, design, visible: Boolean(href) || design });
}
