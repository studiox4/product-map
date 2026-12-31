import { describe, it, expect, afterEach, vi } from 'vitest';
import { loadConfig, assertConfig } from './config';

afterEach(() => {
  vi.unstubAllEnvs();
});

describe('loadConfig', () => {
  it('uses a dev fallback secret when AUTH_SECRET unset and not production', () => {
    vi.stubEnv('AUTH_SECRET', undefined);
    vi.stubEnv('NODE_ENV', 'development');
    const cfg = loadConfig();
    expect(cfg.authSecret.length).toBeGreaterThan(0);
    expect(cfg.isProd).toBe(false);
  });

  it('parses ALLOW_OPEN_SIGNUP and TRUST_PROXY booleans', () => {
    vi.stubEnv('ALLOW_OPEN_SIGNUP', 'true');
    vi.stubEnv('TRUST_PROXY', 'true');
    const cfg = loadConfig();
    expect(cfg.allowOpenSignup).toBe(true);
    expect(cfg.trustProxy).toBe(true);
  });

  it('assertConfig throws in production when AUTH_SECRET is unset', () => {
    vi.stubEnv('NODE_ENV', 'production');
    vi.stubEnv('AUTH_SECRET', '');
    expect(() => assertConfig()).toThrow(/AUTH_SECRET/);
  });

  it('assertConfig succeeds in production when AUTH_SECRET is set', () => {
    vi.stubEnv('NODE_ENV', 'production');
    vi.stubEnv('AUTH_SECRET', 'super-secret-value');
    const cfg = assertConfig();
    expect(cfg.authSecret).toBe('super-secret-value');
    expect(cfg.isProd).toBe(true);
  });
});

describe('loadConfig — mail', () => {
  it('RESEND_API_KEY set → mail.kind is resend', () => {
    vi.stubEnv('RESEND_API_KEY', 're_test_key');
    vi.stubEnv('RESEND_FROM', 'ProductMap <no-reply@example.com>');
    vi.stubEnv('SMTP_HOST', 'smtp.example.com');
    const cfg = loadConfig();
    expect(cfg.mail).toEqual({
      kind: 'resend',
      apiKey: 're_test_key',
      from: 'ProductMap <no-reply@example.com>',
    });
  });

  it('RESEND_FROM unset → falls back to the default from address', () => {
    vi.stubEnv('RESEND_API_KEY', 're_test_key');
    vi.stubEnv('RESEND_FROM', undefined);
    const cfg = loadConfig();
    expect(cfg.mail).toEqual({
      kind: 'resend',
      apiKey: 're_test_key',
      from: 'ProductMap <no-reply@productmap.local>',
    });
  });

  it('no RESEND_API_KEY, SMTP_HOST set → mail.kind is smtp (unchanged shape)', () => {
    vi.stubEnv('RESEND_API_KEY', undefined);
    vi.stubEnv('SMTP_HOST', 'smtp.example.com');
    vi.stubEnv('SMTP_PORT', '465');
    vi.stubEnv('SMTP_USER', 'user');
    vi.stubEnv('SMTP_PASS', 'pass');
    vi.stubEnv('SMTP_FROM', 'ProductMap <no-reply@x>');
    const cfg = loadConfig();
    expect(cfg.mail).toEqual({
      kind: 'smtp',
      host: 'smtp.example.com',
      port: 465,
      user: 'user',
      pass: 'pass',
      from: 'ProductMap <no-reply@x>',
    });
  });

  it('neither RESEND_API_KEY nor SMTP_HOST set → mail is null', () => {
    vi.stubEnv('RESEND_API_KEY', undefined);
    vi.stubEnv('SMTP_HOST', undefined);
    const cfg = loadConfig();
    expect(cfg.mail).toBeNull();
  });

  it('RESEND_FROM empty string → falls back to the default from address (not empty)', () => {
    vi.stubEnv('RESEND_API_KEY', 're_test_key');
    vi.stubEnv('RESEND_FROM', '');
    const cfg = loadConfig();
    expect(cfg.mail).toEqual({
      kind: 'resend',
      apiKey: 're_test_key',
      from: 'ProductMap <no-reply@productmap.local>',
    });
  });

  it('SMTP_FROM empty string → falls back to the default from address (not empty)', () => {
    vi.stubEnv('RESEND_API_KEY', undefined);
    vi.stubEnv('SMTP_HOST', 'smtp.example.com');
    vi.stubEnv('SMTP_FROM', '');
    const cfg = loadConfig();
    expect(cfg.mail).toEqual({
      kind: 'smtp',
      host: 'smtp.example.com',
      port: 587,
      user: undefined,
      pass: undefined,
      from: 'ProductMap <no-reply@productmap.local>',
    });
  });

  it('SMTP_PORT empty string → falls back to port 587 (not 0)', () => {
    vi.stubEnv('RESEND_API_KEY', undefined);
    vi.stubEnv('SMTP_HOST', 'smtp.example.com');
    vi.stubEnv('SMTP_PORT', '');
    const cfg = loadConfig();
    expect(cfg.mail).toMatchObject({ kind: 'smtp', port: 587 });
  });
});

describe('loadConfig — new design', () => {
  function newDesign(flag?: string, nodeEnv?: string) {
    vi.stubEnv('AUTH_SECRET', 'secret');
    vi.stubEnv('NEW_DESIGN', flag);
    vi.stubEnv('NODE_ENV', nodeEnv);
    return loadConfig().newDesign;
  }

  it('is off by default', () => {
    expect(newDesign()).toBe(false);
    expect(newDesign('')).toBe(false);
    expect(newDesign('0')).toBe(false);
  });

  it('turns on with the setting, in production too', () => {
    expect(newDesign('1')).toBe(true);
    expect(newDesign('true')).toBe(true);
    expect(newDesign('1', 'production')).toBe(true);
  });
});

describe('loadConfig — quick login', () => {
  const LOCAL = 'postgres://localhost:5432/productmap';

  function quickLogin(vars: { flag?: string; nodeEnv?: string; databaseUrl?: string }) {
    vi.stubEnv('AUTH_SECRET', 'secret');
    vi.stubEnv('QUICK_LOGIN', vars.flag);
    vi.stubEnv('NODE_ENV', vars.nodeEnv);
    vi.stubEnv('DATABASE_URL', vars.databaseUrl);
    return loadConfig().quickLogin;
  }

  it('is off by default', () => {
    expect(quickLogin({ databaseUrl: LOCAL })).toBe(false);
    expect(quickLogin({ flag: '', databaseUrl: LOCAL })).toBe(false);
    expect(quickLogin({ flag: '0', databaseUrl: LOCAL })).toBe(false);
  });

  it('turns on with the flag and a local database', () => {
    expect(quickLogin({ flag: '1', databaseUrl: LOCAL })).toBe(true);
    expect(quickLogin({ flag: 'true', databaseUrl: 'postgres://me:pw@127.0.0.1/productmap' })).toBe(true);
    expect(quickLogin({ flag: '1' })).toBe(true); // unset → the localhost default
  });

  it('stays off in production, and says why', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    expect(quickLogin({ flag: '1', nodeEnv: 'production', databaseUrl: LOCAL })).toBe(false);
    expect(warn).toHaveBeenCalledWith(expect.stringContaining('QUICK_LOGIN ignored'));
    warn.mockRestore();
  });

  it.each([
    'postgres://u:p@ep-example.us-east-2.aws.neon.tech/db?sslmode=require',
    'postgres://localhost.example.com/db',
    'postgres://localhost/db?host=db.example.com', // node-postgres honors ?host=
    'postgres:///db', // host comes from PGHOST
    'not a url',
    '',
  ])('stays off when the database is not on this machine, even without NODE_ENV: %s', (databaseUrl) => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    expect(quickLogin({ flag: '1', databaseUrl })).toBe(false);
    warn.mockRestore();
  });
});
