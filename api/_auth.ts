// One shared dashboard password (DASHBOARD_PASSWORD). Logging in sets an HttpOnly cookie holding
// an HMAC of a fixed string keyed with that password, so changing the password logs everyone out.
import { createHmac, timingSafeEqual } from 'node:crypto';

const COOKIE = 'efuel_session';
const MAX_AGE_S = 30 * 24 * 3600;

function hmac(key: string) {
  return createHmac('sha256', key).update('efuel-session-v1').digest('base64url');
}

function same(a: string, b: string) {
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
}

/** False while DASHBOARD_PASSWORD is unset: nobody gets in by default. */
export function authed(cookieHeader: string | null | undefined) {
  const password = process.env.DASHBOARD_PASSWORD;
  const token = cookieHeader?.match(/(?:^|;\s*)efuel_session=([^;]+)/)?.[1];
  return Boolean(password && token && same(token, hmac(password)));
}

export function passwordOk(input: unknown) {
  const password = process.env.DASHBOARD_PASSWORD;
  return Boolean(password && typeof input === 'string' && same(hmac(input), hmac(password)));
}

export function sessionCookie() {
  return `${COOKIE}=${hmac(process.env.DASHBOARD_PASSWORD!)}; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=${MAX_AGE_S}`;
}

export const CLEAR_COOKIE = `${COOKIE}=; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=0`;
