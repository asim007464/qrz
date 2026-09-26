export const PUBLIC_SITE_URL = "https://www.qrz.info";

export function getSiteUrl(): string {
  const fromEnv = process.env.NEXT_PUBLIC_SITE_URL?.trim().replace(/\/$/, "");
  if (fromEnv && !/localhost|127\.0\.0\.1/i.test(fromEnv)) return fromEnv;
  const vercelProd = process.env.VERCEL_PROJECT_PRODUCTION_URL?.trim();
  if (vercelProd && !/localhost|127\.0\.0\.1/i.test(vercelProd)) {
    return `https://${vercelProd.replace(/^https?:\/\//, "")}`;
  }
  return PUBLIC_SITE_URL;
}

export function getAuthCallbackUrl(): string {
  return `${getSiteUrl()}/auth/callback`;
}

export function buildEmailVerificationUrl(hashedToken: string): string {
  const params = new URLSearchParams({ token_hash: hashedToken, type: "signup" });
  return `${getAuthCallbackUrl()}?${params.toString()}`;
}
