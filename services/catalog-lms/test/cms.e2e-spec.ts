import type { INestApplication } from '@nestjs/common';
import { PrismaClient } from '../generated/prisma';
import request from 'supertest';
import { seedContent } from '../scripts/seed';
import { adminToken, bootApp, tinyPng, tokenFor } from './helpers';

const prisma = new PrismaClient();
let app: INestApplication;
let admin: string;
const http = () => request(app.getHttpServer());
const bearer = (t: string) => ({ authorization: `Bearer ${t}` });

beforeAll(async () => {
  app = await bootApp();
  admin = await adminToken();
});
afterAll(async () => {
  await app.close();
  await prisma.$disconnect();
});

describe('public content', () => {
  it('serves published pages with visible sections in order', async () => {
    const res = await http().get('/cms/pages/home').expect(200);
    expect(res.body.title.ar).toContain('مساقي كيدز');
    expect(res.body.sections.map((s: { key: string }) => s.key)).toEqual([
      'hero',
      'stats',
      'about',
      'journey',
      'fields',
      'age-groups',
      'english',
      'smart-center',
      'schools',
    ]);
    expect(res.body.sections[0].content.primary.href).toBe('/programs');
  });

  it('hides unpublished pages and unknown keys (404)', async () => {
    await http().get('/cms/pages/privacy').expect(404);
    await http().get('/cms/pages/terms').expect(404);
    await http().get('/cms/pages/nope').expect(404);
  });

  it('serves only published FAQ items', async () => {
    const res = await http().get('/cms/faq').expect(200);
    expect(res.body).toEqual([]); // the seeded questions are drafts
  });

  it('serves empty settings before the admin fills them', async () => {
    const res = await http().get('/cms/settings').expect(200);
    expect(res.body).toMatchObject({ phone: '', email: '', socials: { instagram: '' } });
  });
});

describe('admin permissions', () => {
  it('requires cms.manage for every admin CMS route', async () => {
    const parent = await tokenFor();
    const trainer = await tokenFor({ roles: ['TRAINER'], perms: ['cohorts.teach'] });
    const child = await tokenFor({ roles: ['CHILD'], scope: 'child' });
    for (const t of [parent, trainer, child]) {
      await http().get('/admin/cms/pages').set(bearer(t)).expect(403);
      await http().put('/admin/cms/settings').set(bearer(t)).send({}).expect(403);
    }
    await http().get('/admin/cms/pages').expect(401);
  });
});

describe('editing pages', () => {
  it('lists pages including drafts, edits a section, and the public page changes', async () => {
    const list = await http().get('/admin/cms/pages').set(bearer(admin)).expect(200);
    expect(list.body.map((p: { key: string }) => p.key)).toEqual(
      expect.arrayContaining(['home', 'about', 'privacy', 'terms']),
    );

    const page = (await http().get('/admin/cms/pages/about').set(bearer(admin)).expect(200)).body;
    const vision = page.sections.find((s: { key: string }) => s.key === 'vision');
    await http()
      .patch(`/admin/cms/sections/${vision.id}`)
      .set(bearer(admin))
      .send({
        content: {
          heading: { ar: 'رؤيتنا', en: 'Our vision' },
          body: { ar: 'رؤية جديدة', en: 'A new vision' },
        },
      })
      .expect(200);

    const pub = (await http().get('/cms/pages/about').expect(200)).body;
    expect(pub.sections.find((s: { key: string }) => s.key === 'vision').content.body.ar).toBe(
      'رؤية جديدة',
    );
  });

  it('rejects malformed content: wrong shape, extra keys, missing Arabic, unsafe links', async () => {
    const page = (await http().get('/admin/cms/pages/home').set(bearer(admin)).expect(200)).body;
    const hero = page.sections.find((s: { key: string }) => s.key === 'hero');
    const base = { heading: { ar: 'عنوان', en: 'Title' }, body: { ar: 'نص', en: 'Text' } };
    const bad = [
      { heading: 'not localized', body: base.body },
      { ...base, script: '<script>alert(1)</script>' },
      { ...base, heading: { ar: '', en: 'English only' } },
      { ...base, primary: { label: { ar: 'x', en: 'x' }, href: 'javascript:alert(1)' } },
      { ...base, primary: { label: { ar: 'x', en: 'x' }, href: '//evil.example' } },
      { ...base, primary: { label: { ar: 'x', en: 'x' }, href: 'http://insecure.example' } },
      { ...base, mediaId: '00000000-0000-4000-8000-000000000000' }, // no such image
    ];
    for (const content of bad) {
      await http()
        .patch(`/admin/cms/sections/${hero.id}`)
        .set(bearer(admin))
        .send({ content })
        .expect(400);
    }
    // a good external https link and an internal anchor are fine
    await http()
      .patch(`/admin/cms/sections/${hero.id}`)
      .set(bearer(admin))
      .send({
        content: {
          ...base,
          primary: { label: { ar: 'واتساب', en: 'WhatsApp' }, href: 'https://wa.me/966500000000' },
          secondary: { label: { ar: 'تواصل', en: 'Contact' }, href: '/contact#form' },
        },
      })
      .expect(200);
  });

  it('adds, hides, reorders and deletes sections', async () => {
    const added = (
      await http()
        .post('/admin/cms/pages/contact/sections')
        .set(bearer(admin))
        .send({ type: 'CARDS' })
        .expect(201)
    ).body;
    expect(added.content.items).toEqual([]);

    await http()
      .patch(`/admin/cms/sections/${added.id}`)
      .set(bearer(admin))
      .send({ visible: false })
      .expect(200);
    let pub = (await http().get('/cms/pages/contact').expect(200)).body;
    expect(pub.sections.map((s: { id: string }) => s.id)).not.toContain(added.id);

    const page = (await http().get('/admin/cms/pages/contact').set(bearer(admin)).expect(200)).body;
    const ids = page.sections.map((s: { id: string }) => s.id).reverse();
    const reordered = (
      await http()
        .put('/admin/cms/pages/contact/sections/order')
        .set(bearer(admin))
        .send({ ids })
        .expect(200)
    ).body;
    expect(reordered.sections.map((s: { id: string }) => s.id)).toEqual(ids);
    // the order must list every section exactly once
    await http()
      .put('/admin/cms/pages/contact/sections/order')
      .set(bearer(admin))
      .send({ ids: [ids[0]] })
      .expect(400);

    await http().delete(`/admin/cms/sections/${added.id}`).set(bearer(admin)).expect(204);
    pub = (await http().get('/admin/cms/pages/contact').set(bearer(admin)).expect(200)).body;
    expect(pub.sections.map((s: { position: number }) => s.position)).toEqual([0]);
  });

  it('publishes a draft page', async () => {
    await http()
      .patch('/admin/cms/pages/terms')
      .set(bearer(admin))
      .send({ published: true })
      .expect(200);
    await http().get('/cms/pages/terms').expect(200);
    await http()
      .patch('/admin/cms/pages/terms')
      .set(bearer(admin))
      .send({ published: false })
      .expect(200);
    await http().get('/cms/pages/terms').expect(404);
  });
});

describe('FAQ and settings', () => {
  it('creates, publishes and deletes questions', async () => {
    const item = (
      await http()
        .post('/admin/cms/faq')
        .set(bearer(admin))
        .send({ category: 'GENERAL', questionAr: 'سؤال؟', answerAr: 'جواب.', published: true })
        .expect(201)
    ).body;
    expect(
      (await http().get('/cms/faq?category=GENERAL').expect(200)).body.map(
        (f: { id: string }) => f.id,
      ),
    ).toContain(item.id);
    await http()
      .patch(`/admin/cms/faq/${item.id}`)
      .set(bearer(admin))
      .send({ published: false })
      .expect(200);
    expect((await http().get('/cms/faq').expect(200)).body).toEqual([]);
    await http().delete(`/admin/cms/faq/${item.id}`).set(bearer(admin)).expect(204);
    await http()
      .post('/admin/cms/faq')
      .set(bearer(admin))
      .send({ category: 'NOPE', questionAr: 'x', answerAr: 'y' })
      .expect(400);
  });

  it('validates settings strictly', async () => {
    const good = {
      phone: '+966500000000',
      email: 'info@example.com',
      whatsapp: '',
      address: { ar: 'الرياض', en: 'Riyadh' },
      socials: {
        instagram: 'https://instagram.com/example',
        x: '',
        tiktok: '',
        snapchat: '',
        youtube: '',
        linkedin: '',
      },
    };
    await http().put('/admin/cms/settings').set(bearer(admin)).send(good).expect(200);
    expect((await http().get('/cms/settings').expect(200)).body).toEqual(good);

    await http()
      .put('/admin/cms/settings')
      .set(bearer(admin))
      .send({ ...good, phone: '0500000000' })
      .expect(400);
    await http()
      .put('/admin/cms/settings')
      .set(bearer(admin))
      .send({ ...good, socials: { ...good.socials, x: 'javascript:alert(1)' } })
      .expect(400);
    await http()
      .put('/admin/cms/settings')
      .set(bearer(admin))
      .send({ ...good, extra: 1 })
      .expect(400);
  });
});

describe('media library', () => {
  it('uploads a real image, serves it publicly, and records its size', async () => {
    const up = await http()
      .post('/admin/cms/media')
      .set(bearer(admin))
      .field('altAr', 'أطفال يبنون روبوتًا')
      .attach('file', tinyPng(), { filename: 'kids.png', contentType: 'image/png' })
      .expect(201);
    expect(up.body).toMatchObject({
      mime: 'image/png',
      width: 3,
      height: 2,
      alt: { ar: 'أطفال يبنون روبوتًا' },
    });

    const img = await http().get(`/media/${up.body.id}`).buffer(true).expect(200);
    expect(img.headers['content-type']).toBe('image/png');
    expect(img.headers['cache-control']).toContain('immutable');
    expect(img.headers['x-content-type-options']).toBe('nosniff');
    expect(Buffer.compare(img.body as Buffer, tinyPng())).toBe(0);
  });

  it('refuses non-images even when they claim to be images (SVG, HTML, script)', async () => {
    const fakes = [
      { body: Buffer.from('<svg onload="alert(1)"></svg>'), name: 'x.svg', type: 'image/svg+xml' },
      {
        body: Buffer.from('<html><script>alert(1)</script></html>'),
        name: 'x.png',
        type: 'image/png',
      },
      { body: Buffer.from('MZ\x90\x00 not an image'), name: 'x.jpg', type: 'image/jpeg' },
    ];
    for (const f of fakes) {
      await http()
        .post('/admin/cms/media')
        .set(bearer(admin))
        .field('altAr', 'x')
        .attach('file', f.body, { filename: f.name, contentType: f.type })
        .expect(400);
    }
  });

  it('refuses files over 5 MB', async () => {
    const big = Buffer.concat([tinyPng(), Buffer.alloc(5 * 1024 * 1024)]);
    await http()
      .post('/admin/cms/media')
      .set(bearer(admin))
      .field('altAr', 'x')
      .attach('file', big, { filename: 'big.png', contentType: 'image/png' })
      .expect(413);
  });

  it('a used image cannot be deleted; an unused one can', async () => {
    const up = (
      await http()
        .post('/admin/cms/media')
        .set(bearer(admin))
        .field('altAr', 'صورة')
        .attach('file', tinyPng(), { filename: 'a.png', contentType: 'image/png' })
        .expect(201)
    ).body;
    const page = (await http().get('/admin/cms/pages/smart-center').set(bearer(admin)).expect(200))
      .body;
    const hero = page.sections[0];
    await http()
      .patch(`/admin/cms/sections/${hero.id}`)
      .set(bearer(admin))
      .send({ content: { ...hero.content, mediaId: up.id } })
      .expect(200);

    await http().delete(`/admin/cms/media/${up.id}`).set(bearer(admin)).expect(409);
    const { mediaId: _m, ...without } = hero.content;
    await http()
      .patch(`/admin/cms/sections/${hero.id}`)
      .set(bearer(admin))
      .send({ content: without })
      .expect(200);
    await http().delete(`/admin/cms/media/${up.id}`).set(bearer(admin)).expect(204);
    await http().get(`/media/${up.id}`).expect(404);
  });
});

describe('public forms', () => {
  const partnership = {
    institutionName: 'مدرسة المستقبل',
    institutionType: 'SCHOOL',
    city: 'الرياض',
    contactName: 'أ. نورة',
    phone: '+966500000001',
    email: 'Principal@School.example',
    approxChildren: 120,
    ageGroups: ['7-9', '10-12'],
    programType: 'الروبوتات',
    message: 'نرغب في برنامج روبوتات أسبوعي للصف الرابع.',
  };

  it('stores a partnership request; the team works on it; the public never reads it', async () => {
    await http().post('/forms/partnership').send(partnership).expect(202, { status: 'received' });
    const staff = await tokenFor({ roles: ['ADMIN'], perms: ['partnerships.manage'] });
    const list = (
      await http().get('/admin/forms/partnerships?status=NEW').set(bearer(staff)).expect(200)
    ).body;
    const req = list.items.find(
      (r: { institutionName: string }) => r.institutionName === 'مدرسة المستقبل',
    );
    expect(req).toMatchObject({ email: 'principal@school.example', status: 'NEW' });
    expect(req.ip).toBeUndefined();

    await http()
      .patch(`/admin/forms/partnerships/${req.id}`)
      .set(bearer(staff))
      .send({ status: 'IN_PROGRESS', notes: 'اتصلنا بها يوم الأحد' })
      .expect(200)
      .expect((r) =>
        expect(r.body).toMatchObject({ status: 'IN_PROGRESS', notes: 'اتصلنا بها يوم الأحد' }),
      );

    // a support-only person cannot read partnership requests
    const support = await tokenFor({ roles: ['ADMIN'], perms: ['support.manage'] });
    await http().get('/admin/forms/partnerships').set(bearer(support)).expect(403);
  });

  it('validates every partnership field', async () => {
    await http()
      .post('/forms/partnership')
      .send({ ...partnership, phone: '0500' })
      .expect(400);
    await http()
      .post('/forms/partnership')
      .send({ ...partnership, ageGroups: ['3-4'] })
      .expect(400);
    await http()
      .post('/forms/partnership')
      .send({ ...partnership, approxChildren: 0 })
      .expect(400);
    await http()
      .post('/forms/partnership')
      .send({ ...partnership, status: 'CLOSED' })
      .expect(400);
  });

  it('stores contact messages for support staff only', async () => {
    await http()
      .post('/forms/contact')
      .send({
        name: 'سارة',
        email: 'sara@example.com',
        topic: 'REGISTRATION',
        message: 'كيف أسجل طفلي في دورة الروبوتات؟',
      })
      .expect(202);
    const support = await tokenFor({ roles: ['ADMIN'], perms: ['support.manage'] });
    const list = (await http().get('/admin/forms/messages').set(bearer(support)).expect(200)).body;
    expect(list.items[0]).toMatchObject({ name: 'سارة', topic: 'REGISTRATION', status: 'NEW' });
    // the team is alerted through an event that carries only the message id (ADR 0017)
    const event = await prisma.outboxEvent.findFirstOrThrow({
      where: {
        type: 'cms.form.submitted',
        payload: { path: ['formId'], equals: list.items[0].id },
      },
    });
    expect(event.payload).toEqual({ formId: list.items[0].id, kind: 'contact' });
  });

  it('silently drops spam caught by the hidden field', async () => {
    const before = await prisma.contactMessage.count();
    await http()
      .post('/forms/contact')
      .send({
        name: 'bot',
        email: 'bot@spam.example',
        topic: 'OTHER',
        message: 'buy cheap things now!!!',
        website: 'http://spam',
      })
      .expect(202, { status: 'received' });
    expect(await prisma.contactMessage.count()).toBe(before);
    expect(JSON.stringify(await prisma.outboxEvent.findMany())).not.toContain('bot@spam');
  });
});

describe('audit', () => {
  it('records staff changes without form contents', async () => {
    const rows = await prisma.auditLog.findMany();
    const actions = new Set(rows.map((r) => r.action));
    for (const a of [
      'cms.section_updated',
      'cms.faq_created',
      'cms.settings_updated',
      'media.uploaded',
      'forms.partnership_updated',
    ]) {
      expect(actions).toContain(a);
    }
    expect(JSON.stringify(rows)).not.toContain('اتصلنا بها');
    await expect(prisma.auditLog.deleteMany()).rejects.toThrow(/append-only/);
  });
});

describe('seeding an existing site', () => {
  it('adds new seed sections in place and never touches edited ones', async () => {
    const keys = async () =>
      (
        await prisma.section.findMany({ where: { pageKey: 'home' }, orderBy: { position: 'asc' } })
      ).map((s) => s.key);
    const before = await keys();
    const about = await prisma.section.findUniqueOrThrow({
      where: { pageKey_key: { pageKey: 'home', key: 'about' } },
    });
    await prisma.section.update({
      where: { id: about.id },
      data: { content: { heading: { ar: 'نص عدّله المسؤول', en: 'Edited' }, items: [] } },
    });
    await prisma.section.delete({ where: { pageKey_key: { pageKey: 'home', key: 'journey' } } });

    const log = await seedContent(prisma);
    expect(log).toContain('page home: exists, added new sections journey');
    expect(await keys()).toEqual(before); // back after "about", same order as before
    const edited = await prisma.section.findUniqueOrThrow({ where: { id: about.id } });
    expect((edited.content as { heading: { ar: string } }).heading.ar).toBe('نص عدّله المسؤول');

    // running it again changes nothing
    expect(await seedContent(prisma)).toContain('page home: exists, left untouched');
    await prisma.section.update({
      where: { id: about.id },
      data: { content: about.content as object },
    });
  });
});
