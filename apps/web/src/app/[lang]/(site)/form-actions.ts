'use server';

import { AGE_GROUPS, CONTACT_TOPICS, INSTITUTION_TYPES } from '@masaqy/contracts';
import { callGateway } from '@/lib/gateway';
import { getDictionary, isLocale, type Dictionary, type Locale } from '@/lib/i18n';
import { toE164 } from '@/lib/phone';

export interface PublicFormState {
  status: 'idle' | 'error' | 'success';
  message?: string;
  fieldErrors?: Record<string, string>;
  values?: Record<string, string | string[]>;
}

const str = (fd: FormData, k: string) => {
  const v = fd.get(k);
  return typeof v === 'string' ? v.trim() : '';
};
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

async function context(fd: FormData): Promise<{ lang: Locale; t: Dictionary['forms'] }> {
  const raw = str(fd, 'lang');
  const lang: Locale = isLocale(raw) ? raw : 'ar';
  return { lang, t: (await getDictionary(lang)).forms };
}

function failure(
  t: Dictionary['forms'],
  status: number,
  values: PublicFormState['values'],
): PublicFormState {
  return { status: 'error', message: status === 429 ? t.rateLimited : t.failed, values };
}

export async function contactAction(_: PublicFormState, fd: FormData): Promise<PublicFormState> {
  const { t } = await context(fd);
  const values = {
    name: str(fd, 'name'),
    email: str(fd, 'email').toLowerCase(),
    phone: str(fd, 'phone'),
    topic: str(fd, 'topic'),
    message: str(fd, 'message'),
  };
  const fieldErrors: Record<string, string> = {};
  if (values.name.length < 2) fieldErrors.name = t.required;
  if (!EMAIL.test(values.email)) fieldErrors.email = t.emailInvalid;
  const phone = values.phone ? toE164(values.phone) : undefined;
  if (values.phone && !phone) fieldErrors.phone = t.phoneInvalid;
  if (!(CONTACT_TOPICS as readonly string[]).includes(values.topic)) fieldErrors.topic = t.required;
  if (values.message.length < 10) fieldErrors.message = t.messageShort;
  if (Object.keys(fieldErrors).length) return { status: 'error', fieldErrors, values };

  const res = await callGateway('/forms/contact', {
    body: { ...values, phone: phone ?? undefined, website: str(fd, 'website') || undefined },
  });
  if (!res.ok) return failure(t, res.status, values);
  return { status: 'success', message: t.sent };
}

export async function partnershipAction(
  _: PublicFormState,
  fd: FormData,
): Promise<PublicFormState> {
  const { t } = await context(fd);
  const ageGroups = fd.getAll('ageGroups').filter((v): v is string => typeof v === 'string');
  const values = {
    institutionName: str(fd, 'institutionName'),
    institutionType: str(fd, 'institutionType'),
    city: str(fd, 'city'),
    contactName: str(fd, 'contactName'),
    phone: str(fd, 'phone'),
    email: str(fd, 'email').toLowerCase(),
    approxChildren: str(fd, 'approxChildren'),
    programType: str(fd, 'programType'),
    message: str(fd, 'message'),
    ageGroups,
  };
  const fieldErrors: Record<string, string> = {};
  for (const k of ['institutionName', 'city', 'contactName', 'programType'] as const) {
    if (values[k].length < 2) fieldErrors[k] = t.required;
  }
  if (!(INSTITUTION_TYPES as readonly string[]).includes(values.institutionType))
    fieldErrors.institutionType = t.required;
  const phone = toE164(values.phone);
  if (!phone) fieldErrors.phone = t.phoneInvalid;
  if (!EMAIL.test(values.email)) fieldErrors.email = t.emailInvalid;
  const children = Number(values.approxChildren);
  if (!Number.isInteger(children) || children < 1) fieldErrors.approxChildren = t.required;
  if (!ageGroups.length || !ageGroups.every((a) => (AGE_GROUPS as readonly string[]).includes(a))) {
    fieldErrors.ageGroups = t.partnership.ageRequired;
  }
  if (values.message.length < 10) fieldErrors.message = t.messageShort;
  if (Object.keys(fieldErrors).length) return { status: 'error', fieldErrors, values };

  const res = await callGateway('/forms/partnership', {
    body: { ...values, phone, approxChildren: children, website: str(fd, 'website') || undefined },
  });
  if (!res.ok) return failure(t, res.status, values);
  return { status: 'success', message: t.sent };
}
