'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { CONSENT_TYPES, PIN_LENGTH } from '@masaqy/contracts';
import { callGateway } from '@/lib/gateway';
import { getDictionary, isLocale, type Dictionary, type Locale } from '@/lib/i18n';
import {
  asParent,
  clearSession,
  refreshToken,
  storeKidsSession,
  type SessionTokens,
} from '@/lib/session';

export interface ParentFormState {
  status: 'idle' | 'error' | 'success';
  message?: string;
  fieldErrors?: Record<string, string>;
}

const str = (fd: FormData, key: string) => {
  const v = fd.get(key);
  return typeof v === 'string' ? v.trim() : '';
};
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

async function context(fd: FormData): Promise<{ lang: Locale; t: Dictionary['parent'] }> {
  const raw = str(fd, 'lang');
  const lang: Locale = isLocale(raw) ? raw : 'ar';
  return { lang, t: (await getDictionary(lang)).parent };
}

function childId(fd: FormData): string {
  const id = str(fd, 'childId');
  if (!UUID.test(id)) throw new Error('invalid child id');
  return id;
}

/** Turns the child form into the API body; returns field errors in the parent's language. */
function readChildForm(fd: FormData, t: Dictionary['parent']) {
  const displayName = str(fd, 'displayName');
  const birthYear = Number(str(fd, 'birthYear'));
  const grade = str(fd, 'schoolGrade');
  const body = {
    displayName,
    birthYear,
    schoolGrade: grade || null,
    interests: fd.getAll('interests').filter((v): v is string => typeof v === 'string'),
    avatar: str(fd, 'avatar') || 'rocket',
  };
  const fieldErrors: Record<string, string> = {};
  if (!/^[\p{L}\p{M}][\p{L}\p{M} '-]{0,39}$/u.test(displayName))
    fieldErrors.displayName = t.child.errors.name;
  const age = new Date().getFullYear() - birthYear;
  if (!Number.isInteger(birthYear) || age < 4 || age > 16)
    fieldErrors.birthYear = t.child.errors.age;
  return { body, fieldErrors };
}

function apiError(t: Dictionary['parent'], status: number, detail?: string): ParentFormState {
  if (status === 400 && detail?.includes('up to'))
    return { status: 'error', message: t.child.errors.limit };
  return { status: 'error', message: t.child.errors.generic };
}

export async function createChildAction(
  _: ParentFormState,
  fd: FormData,
): Promise<ParentFormState> {
  const { lang, t } = await context(fd);
  const { body, fieldErrors } = readChildForm(fd, t);
  if (Object.keys(fieldErrors).length) return { status: 'error', fieldErrors };
  const { schoolGrade, ...rest } = body;
  const res = await asParent<{ id: string }>('/children', {
    body: schoolGrade ? { ...rest, schoolGrade } : rest,
  });
  if (!res.ok) return apiError(t, res.status, res.problem.detail);
  revalidatePath(`/${lang}/parent`);
  redirect(`/${lang}/parent/children/${res.data.id}/pin?new=1`);
}

export async function updateChildAction(
  _: ParentFormState,
  fd: FormData,
): Promise<ParentFormState> {
  const { lang, t } = await context(fd);
  const id = childId(fd);
  const { body, fieldErrors } = readChildForm(fd, t);
  // the certificate name is edited only here (a new child starts with none)
  const certificateName = str(fd, 'certificateName');
  if (certificateName && !/^[\p{L}\p{M}][\p{L}\p{M} '-]{0,79}$/u.test(certificateName))
    fieldErrors.certificateName = t.child.errors.name;
  if (Object.keys(fieldErrors).length) return { status: 'error', fieldErrors };
  const res = await asParent(`/children/${id}`, {
    method: 'PATCH',
    body: { ...body, certificateName },
  });
  if (!res.ok) return apiError(t, res.status, res.problem.detail);
  revalidatePath(`/${lang}/parent`, 'layout');
  return { status: 'success', message: t.child.saved };
}

export async function deleteChildAction(fd: FormData): Promise<void> {
  const { lang } = await context(fd);
  const id = childId(fd);
  await asParent(`/children/${id}`, { method: 'DELETE' });
  revalidatePath(`/${lang}/parent`, 'layout');
  redirect(`/${lang}/parent`);
}

export async function setPinAction(_: ParentFormState, fd: FormData): Promise<ParentFormState> {
  const { t } = await context(fd);
  const id = childId(fd);
  const pin = fd.getAll('pin').filter((v): v is string => typeof v === 'string');
  if (pin.length !== PIN_LENGTH) return { status: 'error', message: t.pin.needFour };
  const res = await asParent(`/children/${id}/pin`, { method: 'PUT', body: { pin } });
  if (!res.ok) return { status: 'error', message: t.child.errors.generic };
  return { status: 'success', message: t.pin.saved };
}

export async function removePinAction(_: ParentFormState, fd: FormData): Promise<ParentFormState> {
  const { t } = await context(fd);
  const res = await asParent(`/children/${childId(fd)}/pin`, { method: 'DELETE' });
  if (!res.ok) return { status: 'error', message: t.child.errors.generic };
  return { status: 'success', message: t.pin.removed };
}

export async function setConsentsAction(
  _: ParentFormState,
  fd: FormData,
): Promise<ParentFormState> {
  const { lang, t } = await context(fd);
  const id = childId(fd);
  // unchecked boxes are not posted: every type is sent explicitly, so "off" is recorded too
  const body = Object.fromEntries(CONSENT_TYPES.map((type) => [type, fd.get(type) === 'on']));
  const res = await asParent(`/children/${id}/consents`, { method: 'PUT', body });
  if (!res.ok) return { status: 'error', message: t.child.errors.generic };
  revalidatePath(`/${lang}/parent/children/${id}/privacy`);
  return { status: 'success', message: t.privacy.saved };
}

/**
 * Opens the kids space on this device. The parent's own session is ended first,
 * so the child cannot walk back into payments or settings.
 */
export async function openKidsSpaceAction(fd: FormData): Promise<void> {
  const { lang } = await context(fd);
  const res = await asParent<SessionTokens>(`/children/${childId(fd)}/session`, { method: 'POST' });
  if (!res.ok) redirect(`/${lang}/parent`);

  const parentRefresh = await refreshToken();
  if (parentRefresh) await callGateway('/auth/logout', { body: { refreshToken: parentRefresh } });
  await clearSession();
  await storeKidsSession(res.data);
  redirect(`/${lang}/kids`);
}

/** The parent deletes a project for good: it leaves the gallery and its photos are removed. */
export async function withdrawProjectAction(
  _: ParentFormState,
  fd: FormData,
): Promise<ParentFormState> {
  const { lang, t } = await context(fd);
  const id = childId(fd);
  const projectId = str(fd, 'projectId');
  if (!UUID.test(projectId)) return { status: 'error', message: t.child.errors.generic };
  const res = await asParent(`/family/projects/${projectId}`, { method: 'DELETE' });
  if (!res.ok) return { status: 'error', message: t.child.errors.generic };
  revalidatePath(`/${lang}/parent/children/${id}/work`);
  return { status: 'success', message: t.work.withdrawn };
}

// ---------- registration and payment (Step 16) ----------

export type CheckoutState = { status: 'idle' } | { status: 'error'; message: string };

/**
 * Starts a checkout: billing holds a seat at the course price and returns Moyasar's payment page
 * (or confirms at once for a free course). The price never comes from this form.
 */
export async function startCheckoutAction(_: CheckoutState, fd: FormData): Promise<CheckoutState> {
  const { lang, t } = await context(fd);
  const e = t.enroll.errors;
  const cohortId = str(fd, 'cohortId');
  const child = str(fd, 'childId');
  if (!UUID.test(cohortId)) return { status: 'error', message: e.GENERIC };
  if (!UUID.test(child)) return { status: 'error', message: e.CHOOSE_CHILD };
  if (fd.get('terms') !== 'on') return { status: 'error', message: e.TERMS };

  const res = await asParent<{ orderId: string; status: string; checkoutUrl: string | null }>(
    '/billing/checkout',
    { body: { cohortId, childId: child, acceptTerms: true, lang } },
  );
  if (!res.ok) {
    const code = res.problem.code as keyof typeof e | undefined;
    return { status: 'error', message: (code && e[code]) || e.GENERIC };
  }
  // only billing's answer decides where to go: Moyasar's page, or the order itself
  redirect(res.data.checkoutUrl ?? `/${lang}/parent/orders/${res.data.orderId}?from=checkout`);
}

export async function refreshOrderAction(fd: FormData): Promise<void> {
  const { lang } = await context(fd);
  const id = str(fd, 'orderId');
  if (!UUID.test(id)) return;
  await asParent(`/billing/orders/${id}/refresh`, { method: 'POST' });
  revalidatePath(`/${lang}/parent/orders/${id}`);
}

export async function cancelOrderAction(
  _: ParentFormState,
  fd: FormData,
): Promise<ParentFormState> {
  const { lang, t } = await context(fd);
  const id = str(fd, 'orderId');
  if (!UUID.test(id)) return { status: 'error', message: t.orders.error };
  const res = await asParent(`/billing/orders/${id}/cancel`, { method: 'POST' });
  if (!res.ok) return { status: 'error', message: t.orders.error };
  revalidatePath(`/${lang}/parent/orders/${id}`);
  return { status: 'success', message: t.orders.cancelled };
}
