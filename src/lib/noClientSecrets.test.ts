import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';

// Guards against reintroducing a client-side login or a privileged key in frontend code.
const SRC = path.resolve(__dirname, '..');

function files(dir: string): string[] {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) return files(p);
    return /\.(ts|tsx)$/.test(e.name) && !e.name.endsWith('.test.ts') ? [p] : [];
  });
}

const sources = files(SRC).map((f) => ({ f: path.relative(SRC, f), text: fs.readFileSync(f, 'utf8') }));

describe('frontend source', () => {
  it('has no hardcoded admin credentials or printed default login', () => {
    for (const { f, text } of sources) {
      expect(text, f).not.toMatch(/ADMIN_CREDENTIALS/);
      expect(text, f).not.toMatch(/default credentials/i);
      expect(text, f).not.toMatch(/password\s*[:=]\s*['"`][^'"`]+['"`]/i);
    }
  });

  it('does not trust a localStorage admin flag', () => {
    for (const { f, text } of sources) {
      expect(text, f).not.toMatch(/localStorage\.\w+\(\s*['"]adminAuth/);
    }
  });

  it('references no service-role or secret key', () => {
    // lib/adminAuth.ts names the role only to refuse it (assertPublicKey).
    for (const { f, text } of sources.filter((s) => s.f !== path.join('lib', 'adminAuth.ts'))) {
      expect(text, f).not.toMatch(/service_role|SERVICE_ROLE|sb_secret_[A-Za-z0-9]/);
    }
  });
});
