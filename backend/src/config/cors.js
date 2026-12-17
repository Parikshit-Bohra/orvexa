const configuredOrigins = (process.env.CLIENT_URL || '')
  .split(',')
  .map((origin) => origin.trim())
  .filter(Boolean);

const developmentOrigins =
  process.env.NODE_ENV === 'production'
    ? []
    : ['http://localhost:5173', 'http://127.0.0.1:5173'];

// Allow Vercel preview deployments for orvexa-prod, orvexa-staging, and orvexa-test
const vercelPreviewPattern =
  /^https:\/\/orvexa-(prod|staging|test)-[a-z0-9-]+\.vercel\.app$/;

export const clientCorsOptions = {
  origin: [
    ...new Set([...configuredOrigins, ...developmentOrigins]),
    vercelPreviewPattern,
  ],
  credentials: true,
};