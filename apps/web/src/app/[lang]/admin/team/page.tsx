import { notFound } from 'next/navigation';
import { Badge } from '@masaqy/ui';
import { getDictionary, isLocale } from '@/lib/i18n';
import { asStaff, currentUser, myPermissions } from '@/lib/session';
import { InviteStaffForm, StaffStatusForm } from '../team-forms';

interface StaffUser {
  id: string;
  name: string;
  email: string;
  roles: string[];
  status: 'ACTIVE' | 'DISABLED';
  emailVerified: boolean;
}

/** Trainers and administrators: who they are, invitations, and disabling an account. */
export default async function AdminTeam({ params }: { params: Promise<{ lang: string }> }) {
  const { lang } = await params;
  if (!isLocale(lang)) notFound();
  const [dict, perms, me, trainers, admins] = await Promise.all([
    getDictionary(lang),
    myPermissions(),
    currentUser(),
    asStaff<{ items: StaffUser[] }>('/admin/users?role=TRAINER&take=100'),
    asStaff<{ items: StaffUser[] }>('/admin/users?role=ADMIN&take=100'),
  ]);
  const t = dict.admin;
  if (!perms.includes('users.read')) return <p role="alert">{t.common.noPermission}</p>;
  const byId = new Map<string, StaffUser>();
  for (const u of [
    ...(admins.ok ? admins.data.items : []),
    ...(trainers.ok ? trainers.data.items : []),
  ])
    byId.set(u.id, u);
  const team = [...byId.values()];
  const canManage = perms.includes('users.manage');

  return (
    <div className="space-y-6">
      <header className="space-y-1">
        <h1 className="text-2xl font-bold text-plum-700">{t.team.title}</h1>
        <p className="text-ink-soft">{t.team.intro}</p>
      </header>

      {canManage ? (
        <section
          aria-labelledby="invite"
          className="space-y-3 rounded-card border border-line bg-white p-5"
        >
          <h2 id="invite" className="text-lg font-bold">
            {t.team.invite}
          </h2>
          <InviteStaffForm t={t} lang={lang} />
        </section>
      ) : null}

      <section aria-labelledby="members" className="rounded-card border border-line bg-white">
        <h2 id="members" className="sr-only">
          {t.team.title}
        </h2>
        {team.length ? (
          <ul className="divide-y divide-line">
            {team.map((u) => (
              <li key={u.id} className="flex flex-wrap items-center justify-between gap-3 p-4">
                <span>
                  <span className="block font-semibold">{u.name}</span>
                  <span className="block text-sm text-ink-muted" dir="ltr">
                    {u.email}
                  </span>
                </span>
                <span className="flex flex-wrap items-center gap-2">
                  {u.roles
                    .filter((r): r is 'ADMIN' | 'TRAINER' => r === 'ADMIN' || r === 'TRAINER')
                    .map((r) => (
                      <Badge key={r} tone="sky">
                        {t.team.roles[r]}
                      </Badge>
                    ))}
                  {!u.emailVerified ? <Badge tone="sun">{t.team.pending}</Badge> : null}
                  <Badge tone={u.status === 'ACTIVE' ? 'success' : 'warning'}>
                    {t.team.statuses[u.status]}
                  </Badge>
                  {canManage && u.id !== me?.id ? (
                    <StaffStatusForm
                      t={t}
                      lang={lang}
                      id={u.id}
                      disabled={u.status === 'DISABLED'}
                    />
                  ) : null}
                </span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="p-4 text-ink-muted">{t.team.none}</p>
        )}
      </section>
    </div>
  );
}
