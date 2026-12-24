import { describe, it, expect, vi } from 'vitest';
import { signInAdmin, checkIsAdmin, assertPublicKey, type AuthClient } from './adminAuth';

function fakeClient(opts: { signInError?: string; isAdmin?: boolean; rpcError?: string; hasSession?: boolean }) {
  const signOut = vi.fn(async () => ({ error: null }));
  const rpc = vi.fn(async (_fn: string) =>
    opts.rpcError ? { data: null, error: { message: opts.rpcError } } : { data: opts.isAdmin ?? false, error: null },
  );
  const client: AuthClient = {
    auth: {
      signInWithPassword: vi.fn(async () =>
        opts.signInError
          ? { data: { session: null }, error: { message: opts.signInError } }
          : { data: { session: { user: { id: 'u1' } } }, error: null },
      ),
      signOut,
      getSession: vi.fn(async () => ({
        data: { session: opts.hasSession === false ? null : { user: { id: 'u1' } } },
        error: null,
      })),
    },
    rpc,
  };
  return { client, signOut, rpc };
}

describe('signInAdmin', () => {
  it('fails closed when Supabase is not configured', async () => {
    const res = await signInAdmin(null, 'a@b.c', 'pw');
    expect(res.ok).toBe(false);
    expect(res.error).toMatch(/not configured/i);
  });

  it('rejects bad credentials', async () => {
    const { client, rpc } = fakeClient({ signInError: 'Invalid login credentials' });
    const res = await signInAdmin(client, 'a@b.c', 'wrong');
    expect(res.ok).toBe(false);
    expect(rpc).not.toHaveBeenCalled();
  });

  it('asks the database (is_admin RPC), not the browser, for the admin role', async () => {
    const { client, rpc } = fakeClient({ isAdmin: true });
    const res = await signInAdmin(client, 'a@b.c', 'pw');
    expect(rpc).toHaveBeenCalledWith('is_admin');
    expect(res.ok).toBe(true);
  });

  it('signs out an authenticated user who is not an admin', async () => {
    const { client, signOut } = fakeClient({ isAdmin: false });
    const res = await signInAdmin(client, 'a@b.c', 'pw');
    expect(res.ok).toBe(false);
    expect(res.error).toMatch(/not an admin/i);
    expect(signOut).toHaveBeenCalled();
  });

  it('fails closed when the role check errors', async () => {
    const { client, signOut } = fakeClient({ rpcError: 'boom' });
    const res = await signInAdmin(client, 'a@b.c', 'pw');
    expect(res.ok).toBe(false);
    expect(signOut).toHaveBeenCalled();
  });
});

describe('checkIsAdmin', () => {
  it('is false without a client', async () => {
    expect(await checkIsAdmin(null)).toBe(false);
  });
  it('is false without a session, without calling the RPC', async () => {
    const { client, rpc } = fakeClient({ hasSession: false, isAdmin: true });
    expect(await checkIsAdmin(client)).toBe(false);
    expect(rpc).not.toHaveBeenCalled();
  });
  it('trusts only a strict true from the RPC', async () => {
    expect(await checkIsAdmin(fakeClient({ isAdmin: true }).client)).toBe(true);
    expect(await checkIsAdmin(fakeClient({ isAdmin: false }).client)).toBe(false);
    expect(await checkIsAdmin(fakeClient({ rpcError: 'x' }).client)).toBe(false);
  });
});

describe('assertPublicKey', () => {
  const jwt = (payload: object) =>
    ['e30', Buffer.from(JSON.stringify(payload)).toString('base64url'), 'sig'].join('.');

  it('accepts an anon JWT and a publishable key', () => {
    expect(() => assertPublicKey(jwt({ role: 'anon' }))).not.toThrow();
    expect(() => assertPublicKey('sb_publishable_example')).not.toThrow();
  });
  it('refuses a service-role JWT', () => {
    expect(() => assertPublicKey(jwt({ role: 'service_role' }))).toThrow(/privileged/i);
  });
  it('refuses a secret key', () => {
    expect(() => assertPublicKey('sb_secret_example')).toThrow(/privileged/i);
  });
});
