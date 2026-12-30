import 'server-only';

export const isPublicApiOffline = process.env.VERCEL === '1' && !process.env.GATEWAY_URL?.trim();
