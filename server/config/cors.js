const DEFAULT_ALLOWED_ORIGINS = [
  "http://localhost:5173",
  "http://localhost:5174",
  "http://localhost:3000",
  "https://ecommerce-7lph.vercel.app",
  "https://marketgen-ai-ecommerce.vercel.app",
  "https://frontend-nine-orcin-72.vercel.app",
];

/**
 * Returns the deduplicated list of allowed CORS origins.
 * Supports overriding or extending via comma-separated CLIENT_URL env var.
 */
export function getAllowedOrigins() {
  const extraOrigins = (process.env.CLIENT_URL || "")
    .split(",")
    .map((origin) => origin.trim())
    .filter(Boolean);

  return [...new Set([...DEFAULT_ALLOWED_ORIGINS, ...extraOrigins])];
}
