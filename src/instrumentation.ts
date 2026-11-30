import { getServerEnv } from '@/server';

// Runs once when the server starts (Next.js instrumentation, also on Cloudflare
// through OpenNext). A missing or invalid secret stops the server here instead
// of failing on the first request (spec Q-SEC-3).
export const register = async () => {
  getServerEnv();
};
