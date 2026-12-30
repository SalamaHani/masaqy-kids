import type {
  Bilingual,
  EventEnvelope,
  EventPayloads,
  EventType,
  NotificationKind,
  UpcomingSession,
} from '@masaqy/contracts';

/**
 * What every notification says, in Arabic (default) and English. One function per event:
 * it gets the event and returns the messages to deliver. Pure, so it is easy to test.
 */

export type Locale = 'ar' | 'en';

/** The stored content of a message: rendered in the reader's language when shown or sent. */
export interface MessageContent {
  title: Bilingual;
  body: Bilingual;
  /** a path in the web app without the language prefix, e.g. /parent/orders/<id> */
  link: string | null;
}

export interface Message extends MessageContent {
  /** "user:<id>" for a person; a plain address for team alerts (email only) */
  recipient: string;
  /** in-app inbox entry (people only) */
  inbox: { userId: string; kind: NotificationKind } | null;
  email: boolean;
}

export interface RenderedMail {
  subject: string;
  text: string;
  html: string;
}

const TZ = 'Asia/Riyadh';

export function formatWhen(iso: string, locale: Locale): string {
  return new Intl.DateTimeFormat(locale === 'ar' ? 'ar-SA-u-ca-gregory-nu-latn' : 'en-GB', {
    timeZone: TZ,
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    hour: 'numeric',
    minute: '2-digit',
  }).format(new Date(iso));
}

export function formatMoney(halalas: number, currency: string, locale: Locale): string {
  const amount = (halalas / 100).toFixed(2);
  if (currency === 'SAR') return locale === 'ar' ? `${amount} ر.س` : `SAR ${amount}`;
  return `${currency} ${amount}`;
}

/** A message for one parent, shown in the inbox and (optionally) emailed. */
function toParent(
  parentId: string,
  kind: NotificationKind,
  content: MessageContent,
  email: boolean,
): Message {
  return { ...content, recipient: `user:${parentId}`, inbox: { userId: parentId, kind }, email };
}

const both = (ar: string, en: string): Bilingual => ({ ar, en });

type Builder<T extends EventType> = (p: EventPayloads[T], teamEmails: string[]) => Message[];

const BUILDERS: { [T in EventType]: Builder<T> } = {
  'billing.order.paid': (p) => [
    toParent(
      p.parentId,
      'PAYMENT',
      {
        title: both('تم الدفع وتأكيد المقعد', 'Payment received, seat confirmed'),
        body: both(
          `استلمنا ${formatMoney(p.amount, p.currency, 'ar')} لتسجيل ${p.childName} في «${p.courseName.ar}».${p.receiptNumber ? ` رقم الإيصال ${p.receiptNumber}.` : ''}`,
          `We received ${formatMoney(p.amount, p.currency, 'en')} for ${p.childName} in "${p.courseName.en}".${p.receiptNumber ? ` Receipt ${p.receiptNumber}.` : ''}`,
        ),
        link: `/parent/orders/${p.orderId}`,
      },
      true,
    ),
  ],
  'billing.order.refunded': (p) => [
    toParent(
      p.parentId,
      'PAYMENT',
      {
        title: both('تم استرداد المبلغ', 'Refund issued'),
        body: both(
          `أعدنا ${formatMoney(p.amount, p.currency, 'ar')} عن تسجيل ${p.childName} في «${p.courseName.ar}». قد يستغرق ظهوره في حسابك بضعة أيام.`,
          `We refunded ${formatMoney(p.amount, p.currency, 'en')} for ${p.childName} in "${p.courseName.en}". It can take a few days to reach your account.`,
        ),
        link: `/parent/orders/${p.orderId}`,
      },
      true,
    ),
  ],
  'lms.enrollment.activated': (p) => [
    toParent(
      p.parentId,
      'ENROLLMENT',
      {
        title: both(`تم تسجيل ${p.childName}`, `${p.childName} is enrolled`),
        body: both(
          `أصبح ${p.childName} ضمن مجموعة «${p.courseName.ar}».${p.startsAt ? ` تبدأ المجموعة ${formatWhen(p.startsAt, 'ar')}.` : ''}`,
          `${p.childName} has a place in "${p.courseName.en}".${p.startsAt ? ` The group starts ${formatWhen(p.startsAt, 'en')}.` : ''}`,
        ),
        link: `/parent/children/${p.childId}`,
      },
      true,
    ),
  ],
  'lms.certificate.issued': (p) => [
    toParent(
      p.parentId,
      'CERTIFICATE',
      {
        title: both(`شهادة جديدة لـ ${p.childName}`, `A new certificate for ${p.childName}`),
        body: both(
          `مبروك! أتمّ ${p.childName} «${p.courseName.ar}». يمكنك تنزيل الشهادة الآن (رمز التحقق ${p.code}).`,
          `Congratulations! ${p.childName} completed "${p.courseName.en}". You can download the certificate now (verification code ${p.code}).`,
        ),
        link: `/parent/children/${p.childId}/work`,
      },
      true,
    ),
  ],
  'lms.project.reviewed': (p) => [
    toParent(
      p.parentId,
      'PROJECT',
      p.approved
        ? {
            title: both('نُشر المشروع في المعرض', 'Project published in the gallery'),
            body: both(
              `وافق فريقنا على مشروع ${p.childName} «${p.title}» وأصبح ظاهرًا في معرض المشاريع.`,
              `Our team approved ${p.childName}'s project "${p.title}"; it now shows in the gallery.`,
            ),
            link: `/parent/children/${p.childId}/work`,
          }
        : {
            title: both('لم يُنشر المشروع', 'Project not published'),
            body: both(
              `راجع فريقنا مشروع ${p.childName} «${p.title}» ولم يُنشر هذه المرة. تجد ملاحظة المراجع في صفحة الأعمال.`,
              `Our team reviewed ${p.childName}'s project "${p.title}" and did not publish it this time. The reviewer's note is on the work page.`,
            ),
            link: `/parent/children/${p.childId}/work`,
          },
      true,
    ),
  ],
  // in the inbox only: homework reviews are frequent and not urgent
  'lms.submission.reviewed': (p) => [
    toParent(
      p.parentId,
      'HOMEWORK',
      {
        title: both('تم تصحيح واجب', 'Homework reviewed'),
        body: both(
          `صحّح المدرب واجب ${p.childName} «${p.assignmentTitle.ar}». النتيجة والملاحظات في حساب الطفل.`,
          `The trainer reviewed ${p.childName}'s homework "${p.assignmentTitle.en}". The score and feedback are in the child's account.`,
        ),
        link: `/parent/children/${p.childId}`,
      },
      false,
    ),
  ],
  'lms.attendance.absent': (p) => [
    toParent(
      p.parentId,
      'ATTENDANCE',
      {
        title: both(`غياب ${p.childName}`, `${p.childName} was absent`),
        body: both(
          `سُجّل غياب ${p.childName} عن جلسة «${p.courseName.ar}» (${formatWhen(p.sessionStartsAt, 'ar')}). إن كان هناك خطأ فتواصل معنا.`,
          `${p.childName} was marked absent from the "${p.courseName.en}" session (${formatWhen(p.sessionStartsAt, 'en')}). If this is a mistake, please contact us.`,
        ),
        link: `/parent/children/${p.childId}`,
      },
      true,
    ),
  ],
  // the team, by email only; the message itself stays in the admin area (no personal data here)
  'cms.form.submitted': (p, team) =>
    team.map((address) => ({
      recipient: address,
      inbox: null,
      email: true,
      title:
        p.kind === 'contact'
          ? both('رسالة تواصل جديدة', 'New contact message')
          : both('طلب شراكة جديد', 'New partnership request'),
      body:
        p.kind === 'contact'
          ? both(
              'وصلت رسالة جديدة من نموذج التواصل.',
              'A new message arrived through the contact form.',
            )
          : both(
              'وصل طلب شراكة جديد من الموقع.',
              'A new partnership request arrived through the website.',
            ),
      link:
        p.kind === 'contact' ? `/admin/messages/${p.formId}` : `/admin/partnerships/${p.formId}`,
    })),
  // the team, by email only: the question itself stays in the admin area
  'support.ticket.opened': (p, team) =>
    team.map((address) => ({
      recipient: address,
      inbox: null,
      email: true,
      title: both(`طلب دعم جديد #${p.number}`, `New support ticket #${p.number}`),
      body: both('فتح أحد أولياء الأمور طلب دعم جديدًا.', 'A parent opened a new support ticket.'),
      link: `/admin/support/${p.ticketId}`,
    })),
  'support.ticket.replied': (p) => [
    toParent(
      p.parentId,
      'SUPPORT',
      {
        title: both(
          `ردّ فريق الدعم على طلبك #${p.number}`,
          `Support answered your ticket #${p.number}`,
        ),
        body: both(
          `أرسل فريق الدعم ردًا على «${p.subject}». اقرأ الرد وتابع المحادثة من حسابك.`,
          `The support team answered "${p.subject}". Read the answer and continue the conversation in your account.`,
        ),
        link: `/parent/support/${p.ticketId}`,
      },
      true,
    ),
  ],
};

export function messagesFor(event: EventEnvelope, teamEmails: string[]): Message[] {
  const build = BUILDERS[event.type] as Builder<EventType> | undefined;
  return build ? build(event.payload, teamEmails) : [];
}

/** One reminder per child and session. */
export function reminderFor(s: UpcomingSession, a: UpcomingSession['attendees'][number]): Message {
  const where = (l: Locale) => (s.location[l] ? ` — ${s.location[l]}` : '');
  return toParent(
    a.parentId,
    'REMINDER',
    {
      title: both(`تذكير: جلسة ${a.childName} قريبًا`, `Reminder: ${a.childName}'s session is soon`),
      body: both(
        `جلسة «${s.courseName.ar}» ${formatWhen(s.startsAt, 'ar')} لمدة ${s.minutes} دقيقة${where('ar')}.`,
        `"${s.courseName.en}" ${formatWhen(s.startsAt, 'en')}, ${s.minutes} minutes${where('en')}.`,
      ),
      link: '/parent',
    },
    true,
  );
}

// ---------- email ----------

export function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/** The same look as identity's emails: light card, brand plum, right-to-left in Arabic. */
export function renderEmail(
  content: MessageContent,
  locale: Locale,
  webUrl: string,
  name?: string,
): RenderedMail {
  const dir = locale === 'ar' ? 'rtl' : 'ltr';
  const title = content.title[locale];
  const greeting = name ? (locale === 'ar' ? `مرحبًا ${name}،` : `Hello ${name},`) : null;
  const paragraphs = [greeting, content.body[locale]].filter((p): p is string => Boolean(p));
  const url = content.link ? new URL(`/${locale}${content.link}`, webUrl).toString() : null;
  const label = locale === 'ar' ? 'افتح في مساقي كيدز' : 'Open in MASAQY Kids';
  const footer =
    locale === 'ar'
      ? 'وصلتك هذه الرسالة لأن لديك حسابًا في مساقي كيدز.'
      : 'You received this email because you have a MASAQY Kids account.';
  const body = paragraphs.map((p) => `<p style="margin:0 0 16px">${escapeHtml(p)}</p>`).join('');
  const cta = url
    ? `<p style="margin:24px 0"><a href="${escapeHtml(url)}" style="background:#7E2A86;color:#fff;padding:12px 28px;border-radius:999px;text-decoration:none;font-weight:600;display:inline-block">${escapeHtml(label)}</a></p>`
    : '';
  const html = `<!doctype html><html lang="${locale}" dir="${dir}"><body style="margin:0;background:#FBFAFE;font-family:Tahoma,Arial,sans-serif;color:#241A33">
<div style="max-width:560px;margin:0 auto;padding:32px 24px;text-align:${dir === 'rtl' ? 'right' : 'left'}">
<p style="color:#7E2A86;font-weight:700;font-size:18px;margin:0 0 24px">${locale === 'ar' ? 'مساقي كيدز' : 'MASAQY Kids'}</p>
<h1 style="font-size:22px;margin:0 0 16px">${escapeHtml(title)}</h1>${body}${cta}
<p style="margin:32px 0 0;font-size:12px;color:#6E6680">${escapeHtml(footer)}</p>
</div></body></html>`;
  const text = [title, '', ...paragraphs, ...(url ? ['', url] : []), '', footer].join('\n');
  return { subject: `${title} — ${locale === 'ar' ? 'مساقي كيدز' : 'MASAQY Kids'}`, html, text };
}
