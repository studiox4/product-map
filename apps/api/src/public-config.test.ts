import { afterEach, describe, expect, it } from 'vitest';
import { app } from './app';
import { config } from './config';

const original = config.newDesign;
afterEach(() => {
  config.newDesign = original;
});

describe('GET /api/config', () => {
  it('answers without signing in, with the new design off by default', async () => {
    const res = await app.request('/api/config');
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ newDesign: false });
  });

  it('reports the new design when it is on, and nothing else', async () => {
    config.newDesign = true;
    const res = await app.request('/api/config');
    expect(await res.json()).toEqual({ newDesign: true });
  });
});
