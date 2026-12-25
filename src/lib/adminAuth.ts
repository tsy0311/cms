// Admin authentication via Supabase Auth. The admin role is decided by the
// database (public.is_admin(), see supabase/migrations/002_*), never by the browser.

type Session = { user: { id: string } } | null;
type AuthError = { message: string } | null;

// Minimal shape of the Supabase client used here (keeps this module testable).
export interface AuthClient {
  auth: {
    signInWithPassword(c: { email: string; password: string }): Promise<{ data: { session: Session }; error: AuthError }>;
    signOut(): Promise<{ error: AuthError }>;
    getSession(): Promise<{ data: { session: Session }; error: AuthError }>;
  };
  rpc(fn: 'is_admin'): PromiseLike<{ data: unknown; error: AuthError }>;
}

export type SignInResult = { ok: boolean; error?: string };

const NOT_CONFIGURED = 'Admin login is not configured (Supabase URL and anon key missing).';

// Refuse privileged keys so they can never be shipped in the frontend bundle.
export function assertPublicKey(key: string): void {
  if (key.startsWith('sb_secret_')) throw new Error('Refusing privileged Supabase key in frontend code.');
  const parts = key.split('.');
  if (parts.length === 3) {
    let role: unknown;
    try {
      const b64 = parts[1].replace(/-/g, '+').replace(/_/g, '/');
      role = JSON.parse(atob(b64.padEnd(b64.length + ((4 - (b64.length % 4)) % 4), '='))).role;
    } catch {
      return;
    }
    if (role === 'service_role') throw new Error('Refusing privileged Supabase key in frontend code.');
  }
}

export async function checkIsAdmin(client: AuthClient | null): Promise<boolean> {
  if (!client) return false;
  const { data } = await client.auth.getSession();
  if (!data.session) return false;
  const { data: isAdmin, error } = await client.rpc('is_admin');
  return !error && isAdmin === true;
}

export async function signInAdmin(client: AuthClient | null, email: string, password: string): Promise<SignInResult> {
  if (!client) return { ok: false, error: NOT_CONFIGURED };
  const { error } = await client.auth.signInWithPassword({ email, password });
  if (error) return { ok: false, error: 'Invalid email or password' };
  const { data: isAdmin, error: rpcError } = await client.rpc('is_admin');
  if (rpcError || isAdmin !== true) {
    await client.auth.signOut();
    return { ok: false, error: rpcError ? 'Could not verify admin access' : 'This account is not an admin' };
  }
  return { ok: true };
}
