export const SITE_NAME = "FinTrac";
export const SITE_TAGLINE = "Explainable fraud-risk detection and investigation";
export const SITE_DESCRIPTION =
  "FinTrac scores transactions for suspicious activity, explains every alert in plain language and supports human-led investigation, with a free scam link and SMS checker.";

export function siteUrl(): URL {
  const explicit = process.env.NEXT_PUBLIC_SITE_URL;
  const vercel = process.env.VERCEL_PROJECT_PRODUCTION_URL || process.env.VERCEL_URL;
  const raw = explicit || (vercel ? `https://${vercel}` : "http://localhost:3000");
  try {
    return new URL(raw);
  } catch {
    return new URL("http://localhost:3000");
  }
}
