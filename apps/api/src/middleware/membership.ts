import { createMiddleware } from 'hono/factory';
import { and, eq, inArray } from 'drizzle-orm';
import { memberships } from '@productmap/db/schema';
import { ROLE_RANK, type MemberRole } from '@productmap/shared';
import { db } from '../db';
import type { AuthEnv } from './auth';

export type MembershipEnv = AuthEnv & { Variables: { currentRole: MemberRole; currentProjectId: string } };

/**
 * Gate a `:projectId` route. Allows instance admins (super-admin → effective
 * 'owner') and members whose role rank >= minRole. 404 for non-members (never
 * leak project existence); 403 for members with an insufficient role.
 * Sets `currentRole` (the effective role) for handlers. Must run after requireAuth.
 */
export function requireMembership(minRole: MemberRole) {
  return createMiddleware<MembershipEnv>(async (c, next) => {
    const user = c.get('currentUser');
    if (!user) return c.json({ error: 'unauthorized' }, 401);
    const projectId = c.req.param('projectId');
    if (!projectId) return c.json({ error: 'not_found' }, 404);

    if (user.role === 'admin') {
      c.set('currentRole', 'owner');
      c.set('currentProjectId', projectId);
      await next();
      return;
    }
    const [m] = await db
      .select({ role: memberships.role })
      .from(memberships)
      .where(and(eq(memberships.userId, user.id), eq(memberships.projectId, projectId)))
      .limit(1);
    if (!m) return c.json({ error: 'not_found' }, 404);
    if (ROLE_RANK[m.role] < ROLE_RANK[minRole]) return c.json({ error: 'forbidden' }, 403);
    c.set('currentRole', m.role);
    c.set('currentProjectId', projectId);
    await next();
  });
}

/**
 * Gate something that belongs to the whole install, not to one project, like
 * starting a project or changing the shared doc templates. Allows instance
 * admins and anyone who can edit at least one project.
 *
 * The two go together. Owning a project counts as editing one, so if anyone
 * could start a project, anyone could give themselves this permission.
 * Must run after requireAuth.
 */
export const requireAnyEditor = createMiddleware<AuthEnv>(async (c, next) => {
  const user = c.get('currentUser');
  if (!user) return c.json({ error: 'unauthorized' }, 401);
  if (user.role !== 'admin') {
    const [edits] = await db
      .select({ projectId: memberships.projectId })
      .from(memberships)
      .where(and(eq(memberships.userId, user.id), inArray(memberships.role, ['editor', 'owner'])))
      .limit(1);
    if (!edits) return c.json({ error: 'forbidden' }, 403);
  }
  await next();
});
