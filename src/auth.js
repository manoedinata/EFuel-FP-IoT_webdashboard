// The dashboard login (api/login.ts). The server checks it on every /api request; this only
// decides whether to show the login page.

/**
 * True when logged in, or when there is no /api at all (`npm run dev`, which serves the page
 * only): then USB works and there is nothing on a server to protect.
 */
export async function loggedIn() {
  const res = await fetch('/api/login', { headers: { Accept: 'application/json' } });
  if (!res.headers.get('content-type')?.includes('application/json')) return true;
  return (await res.json()).ok === true;
}

/** Resolves with an error message, or '' once logged in. */
export async function logIn(password) {
  const res = await fetch('/api/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ password }),
  });
  if (res.ok) return '';
  return (await res.json().catch(() => ({}))).error || `HTTP ${res.status}`;
}

export async function logOut() {
  await fetch('/api/login', { method: 'DELETE' });
  location.reload();
}
