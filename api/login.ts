// GET: { ok } whether this browser is logged in. POST { password }: logs in. DELETE: logs out.
import { authed, CLEAR_COOKIE, passwordOk, sessionCookie } from './_auth.js';

export function GET(request: Request) {
  return Response.json({ ok: authed(request.headers.get('cookie')) });
}

export async function POST(request: Request) {
  const body = await request.json().catch(() => null);
  if (!passwordOk(body?.password)) {
    await new Promise((resolve) => setTimeout(resolve, 1000)); // slows guessing down
    return Response.json({ error: 'Kata sandi salah' }, { status: 401 });
  }
  return Response.json({ ok: true }, { headers: { 'Set-Cookie': sessionCookie() } });
}

export function DELETE() {
  return Response.json({ ok: true }, { headers: { 'Set-Cookie': CLEAR_COOKIE } });
}
