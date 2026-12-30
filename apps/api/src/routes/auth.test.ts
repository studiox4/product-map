import {
  setupTestDb,
  truncateAll,
  closeTestDb,
  createTestUser,
  createTestProject,
  addMembership,
} from '../test/helpers';
import { app } from '../app';
import { config } from '../config';
import { db } from '../db';
import { users } from '@productmap/db/schema';
import { eq } from 'drizzle-orm';
import { MIN_PASSWORD_LENGTH } from '@productmap/shared';
import { describe, it, expect, beforeAll, beforeEach, afterAll, afterEach } from 'vitest';

beforeAll(setupTestDb);
afterAll(closeTestDb);
beforeEach(truncateAll);

const PW = 'x'.repeat(MIN_PASSWORD_LENGTH);
const json = (method: string, body: unknown, headers: Record<string, string> = {}) => ({
  method,
  headers: { 'content-type': 'application/json', ...headers },
  body: JSON.stringify(body),
});
const cookie = (res: Response) => res.headers.get('set-cookie') ?? '';

describe('POST /api/auth/register', () => {
  it('first user becomes admin and gets cookies', async () => {
    const res = await app.request('/api/auth/register', json('POST', { email: 'a@b.co', name: 'Ada', password: PW }));
    expect(res.status).toBe(201);
    const body = await res.json();
    expect(body.role).toBe('admin');
    expect(body.email).toBeUndefined(); // scrubbed
    expect(cookie(res)).toContain('pm_session=');
  });

  it('second self-signup is refused unless ALLOW_OPEN_SIGNUP', async () => {
    await app.request('/api/auth/register', json('POST', { email: 'a@b.co', name: 'Ada', password: PW }));
    const res = await app.request('/api/auth/register', json('POST', { email: 'c@d.co', name: 'Cy', password: PW }));
    expect(res.status).toBe(403);
  });
});

describe('POST /api/auth/login', () => {
  it('logs in a registered user', async () => {
    await app.request('/api/auth/register', json('POST', { email: 'a@b.co', name: 'Ada', password: PW }));
    const res = await app.request('/api/auth/login', json('POST', { email: 'a@b.co', password: PW }));
    expect(res.status).toBe(200);
    expect(cookie(res)).toContain('pm_session=');
  });

  it('returns generic 401 on wrong password (no enumeration)', async () => {
    await app.request('/api/auth/register', json('POST', { email: 'a@b.co', name: 'Ada', password: PW }));
    const res = await app.request('/api/auth/login', json('POST', { email: 'a@b.co', password: 'wrong-password' }));
    expect(res.status).toBe(401);
    const unknown = await app.request('/api/auth/login', json('POST', { email: 'nobody@x.co', password: PW }));
    expect(unknown.status).toBe(401);
  });
});

describe('GET /api/auth/me', () => {
  it('returns the current user with the access cookie', async () => {
    const reg = await app.request('/api/auth/register', json('POST', { email: 'a@b.co', name: 'Ada', password: PW }));
    const setCookie = cookie(reg).split(';')[0]; // pm_session=...
    const res = await app.request('/api/auth/me', { headers: { cookie: setCookie } });
    expect(res.status).toBe(200);
    expect((await res.json()).name).toBe('Ada');
  });

  it('401 without a cookie', async () => {
    expect((await app.request('/api/auth/me')).status).toBe(401);
  });
});

describe('/api/auth/quick-login', () => {
  const PATH = '/api/auth/quick-login';
  const setQuickLogin = (on: boolean) => { config.quickLogin = on; };
  beforeEach(() => setQuickLogin(true));
  afterEach(() => setQuickLogin(false));

  it('404s on both routes and sets no cookie when the flag is off', async () => {
    const user = await createTestUser();
    setQuickLogin(false);
    expect((await app.request(PATH)).status).toBe(404);
    const res = await app.request(PATH, json('POST', { userId: user.id }));
    expect(res.status).toBe(404);
    expect(cookie(res)).toBe('');
  });

  it('404s when the request was addressed to another host, even with the flag on', async () => {
    const user = await createTestUser();
    const url = `https://productmap.example.com${PATH}`;
    expect((await app.request(url)).status).toBe(404);
    const res = await app.request(url, json('POST', { userId: user.id }));
    expect(res.status).toBe(404);
    expect(cookie(res)).toBe('');
  });

  it('lists active users with their project roles and no private fields', async () => {
    const admin = await createTestUser({ name: 'Ada', role: 'admin' });
    const viewer = await createTestUser({ name: 'Vik' });
    const inactive = await createTestUser({ name: 'Ina' });
    const project = await createTestProject('Apollo');
    await addMembership(viewer.id, project.id, 'viewer');
    await db.update(users).set({ isActive: false }).where(eq(users.id, inactive.id));

    const res = await app.request(PATH);
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual([
      { id: admin.id, name: 'Ada', color: admin.color, role: 'admin', projects: [] },
      { id: viewer.id, name: 'Vik', color: viewer.color, role: 'member', projects: [{ name: 'Apollo', role: 'viewer' }] },
    ]);
  });

  it('signs in as the picked user', async () => {
    const user = await createTestUser({ name: 'Vik' });
    const res = await app.request(PATH, json('POST', { userId: user.id }));
    expect(res.status).toBe(200);
    const me = await app.request('/api/auth/me', { headers: { cookie: cookie(res).split(';')[0] } });
    expect((await me.json()).name).toBe('Vik');
  });

  it('refuses an inactive or unknown user, a bad id and a cross-origin request', async () => {
    const user = await createTestUser();
    await db.update(users).set({ isActive: false }).where(eq(users.id, user.id));
    expect((await app.request(PATH, json('POST', { userId: user.id }))).status).toBe(401);
    expect((await app.request(PATH, json('POST', { userId: crypto.randomUUID() }))).status).toBe(401);
    expect((await app.request(PATH, json('POST', { userId: 'nope' }))).status).toBe(400);
    const crossOrigin = json('POST', { userId: user.id }, { origin: 'https://evil.example' });
    expect((await app.request(PATH, crossOrigin)).status).toBe(403);
  });
});
