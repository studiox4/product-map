import { useState, type FormEvent } from 'react';
import { toast } from 'sonner';
import { Map } from 'lucide-react';
import { useCreateProject, useLogout, apiErrorMessage } from '@/lib/api';
import { useEditsAnyProject } from '@/lib/project';
import { Button, Input, Label, Card, CardContent, CardDescription, CardHeader, CardTitle } from '@productmap/ui';

/**
 * First-run gate (shown by AuthedShell when the caller has no active project).
 * Admins, and people who can edit an archived project, get the form. Everyone
 * else is told who can add them.
 */
export default function FirstRun() {
  const canStart = useEditsAnyProject();
  if (canStart === undefined) return null;
  return canStart ? <CreateFirstProject /> : <WaitingToBeAdded />;
}

function WaitingToBeAdded() {
  const logout = useLogout();
  return (
    <div className="mx-auto mt-24 max-w-md">
      <Card>
        <CardHeader>
          <div className="flex items-center gap-2 text-action">
            <Map className="h-5 w-5" aria-hidden />
            <span className="font-display text-sm font-semibold">ProductMap</span>
          </div>
          <CardTitle>You're not in a project yet</CardTitle>
          <CardDescription>
            Ask an admin or a project owner to add you, using the email you signed in with. Then
            reload this page.
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-wrap gap-2">
          <Button onClick={() => window.location.reload()}>Reload</Button>
          <Button
            variant="outline"
            disabled={logout.isPending}
            onClick={() =>
              logout.mutate(undefined, { onSettled: () => window.location.assign('/login') })
            }
          >
            Sign out
          </Button>
        </CardContent>
      </Card>
    </div>
  );
}

/**
 * Creates the caller's first project; on success useCreateProject invalidates
 * the ['projects'] query, the ActiveProjectProvider re-selects, and the app
 * renders the shell normally.
 */
function CreateFirstProject() {
  const create = useCreateProject();
  const [name, setName] = useState('');

  function onSubmit(e: FormEvent) {
    e.preventDefault();
    const trimmed = name.trim();
    if (!trimmed) return;
    create.mutate(
      { name: trimmed },
      { onError: (err) => toast.error(apiErrorMessage(err, 'Could not create project.')) },
    );
  }

  return (
    <div className="mx-auto mt-24 max-w-md">
      <Card>
        <CardHeader>
          <div className="flex items-center gap-2 text-action">
            <Map className="h-5 w-5" aria-hidden />
            <span className="font-display text-sm font-semibold">ProductMap</span>
          </div>
          <CardTitle>Create your first project</CardTitle>
          <CardDescription>
            Projects keep your features, ideas, and roadmap together. Name yours to get started.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={onSubmit} className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="project-name">Project name</Label>
              <Input
                id="project-name"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="My App"
                autoFocus
                required
              />
            </div>
            <Button
              type="submit"
              className="w-full"
              disabled={create.isPending || name.trim().length === 0}
            >
              {create.isPending ? 'Creating…' : 'Create project'}
            </Button>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}
