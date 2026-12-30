import {
  BadRequestException,
  Body,
  ConflictException,
  Controller,
  Get,
  HttpCode,
  Inject,
  Injectable,
  NotFoundException,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import {
  MAX_ACTIVE_TICKETS,
  MAX_TICKET_MESSAGES,
  SUPPORT_CATEGORIES,
  TICKET_BODY_MAX,
  TICKET_STATUSES,
  TICKET_SUBJECT_MAX,
  type AccessTokenClaims,
  type AdminTicketSummary,
  type EventPayloads,
  type SupportCategory,
  type TicketStatus,
  type TicketSummary,
  type TicketView,
} from '@masaqy/contracts';
import { Auth, outboxEvent, RequirePermissions } from '@masaqy/nest-common';
import { Transform, Type } from 'class-transformer';
import { IsIn, IsInt, IsOptional, IsString, IsUUID, Length, Max, Min } from 'class-validator';
import type { SupportTicket, TicketMessage } from '../../generated/prisma';
import { AuditService, Ctx, page, PrismaService, type RequestContext } from '../common';
import { IDENTITY_CLIENT, type IdentityClient } from '../identity-client';

const trim = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value);

class OpenTicketDto {
  @Transform(trim) @IsString() @Length(3, TICKET_SUBJECT_MAX) subject!: string;
  @IsIn(SUPPORT_CATEGORIES) category!: SupportCategory;
  @IsOptional() @IsUUID() childId?: string;
  @Transform(trim) @IsString() @Length(10, TICKET_BODY_MAX) body!: string;
}

class ReplyDto {
  @Transform(trim) @IsString() @Length(1, TICKET_BODY_MAX) body!: string;
}

class StatusDto {
  @IsIn(TICKET_STATUSES) status!: TicketStatus;
}

class AdminListQuery {
  @IsOptional() @IsIn(TICKET_STATUSES) status?: TicketStatus;
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(100) take: number = 25;
  @IsOptional() @IsUUID() cursor?: string;
}

const summary = (t: SupportTicket): TicketSummary => ({
  id: t.id,
  number: t.number,
  subject: t.subject,
  category: t.category,
  status: t.status,
  childId: t.childId,
  createdAt: t.createdAt.toISOString(),
  lastMessageAt: t.lastMessageAt.toISOString(),
});
const messageView = (m: TicketMessage) => ({
  id: m.id,
  fromStaff: m.fromStaff,
  body: m.body,
  createdAt: m.createdAt.toISOString(),
});
const ACTIVE: TicketStatus[] = ['OPEN', 'ANSWERED'];

@Injectable()
export class SupportService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    @Inject(IDENTITY_CLIENT) private readonly identity: IdentityClient,
  ) {}

  // ---------- the requester (a parent) ----------

  async open(me: AccessTokenClaims, dto: OpenTicketDto): Promise<TicketView> {
    if (dto.childId) {
      const child = (await this.identity.lookup([dto.childId])).get(dto.childId);
      if (child?.parentId !== me.sub)
        throw new BadRequestException('childId: not one of your children');
    }
    const active = await this.prisma.supportTicket.count({
      where: { requesterId: me.sub, status: { in: ACTIVE } },
    });
    if (active >= MAX_ACTIVE_TICKETS)
      throw new ConflictException({
        message: `You already have ${MAX_ACTIVE_TICKETS} open tickets. Please wait for an answer.`,
        code: 'TOO_MANY_TICKETS',
      });
    const ticket = await this.prisma.$transaction(async (tx) => {
      const t = await tx.supportTicket.create({
        data: {
          requesterId: me.sub,
          childId: dto.childId ?? null,
          subject: dto.subject,
          category: dto.category,
          messages: { create: { authorId: me.sub, fromStaff: false, body: dto.body } },
        },
        include: { messages: true },
      });
      // the team gets an email alert; the content stays here (ADR 0017: no personal data in events)
      await tx.outboxEvent.create({
        data: outboxEvent('support.ticket.opened', { ticketId: t.id, number: t.number }),
      });
      return t;
    });
    return { ...summary(ticket), messages: ticket.messages.map(messageView) };
  }

  async mine(me: AccessTokenClaims): Promise<TicketSummary[]> {
    const rows = await this.prisma.supportTicket.findMany({
      where: { requesterId: me.sub },
      orderBy: { lastMessageAt: 'desc' },
      take: 100,
    });
    return rows.map(summary);
  }

  /** someone else's ticket answers 404, like a missing one */
  private async own(me: AccessTokenClaims, id: string) {
    const t = await this.prisma.supportTicket.findFirst({ where: { id, requesterId: me.sub } });
    if (!t) throw new NotFoundException('Ticket not found.');
    return t;
  }

  async get(me: AccessTokenClaims, id: string): Promise<TicketView> {
    await this.own(me, id);
    return this.view(id);
  }

  /** a reply reopens a closed or answered ticket for the team */
  async reply(me: AccessTokenClaims, id: string, dto: ReplyDto): Promise<TicketView> {
    await this.own(me, id);
    await this.addMessage(id, me.sub, false, dto.body, 'OPEN');
    return this.view(id);
  }

  async close(me: AccessTokenClaims, id: string): Promise<TicketView> {
    await this.own(me, id);
    await this.prisma.supportTicket.update({ where: { id }, data: { status: 'CLOSED' } });
    return this.view(id);
  }

  // ---------- staff ----------

  async adminList(q: AdminListQuery) {
    const rows = await this.prisma.supportTicket.findMany({
      where: { status: q.status },
      orderBy: [{ lastMessageAt: 'desc' }, { id: 'desc' }],
      take: q.take + 1,
      ...(q.cursor ? { cursor: { id: q.cursor }, skip: 1 } : {}),
    });
    const p = page(rows, q.take);
    return {
      items: p.items.map((t): AdminTicketSummary => ({
        ...summary(t),
        requesterId: t.requesterId,
      })),
      nextCursor: p.nextCursor,
    };
  }

  async counts(): Promise<Record<TicketStatus, number>> {
    const by = await this.prisma.supportTicket.groupBy({ by: ['status'], _count: { _all: true } });
    const out = { OPEN: 0, ANSWERED: 0, CLOSED: 0 };
    for (const b of by) out[b.status] = b._count._all;
    return out;
  }

  async adminGet(id: string): Promise<AdminTicketSummary> {
    const t = await this.prisma.supportTicket.findUnique({ where: { id } });
    if (!t) throw new NotFoundException('Ticket not found.');
    return { ...(await this.view(id)), requesterId: t.requesterId };
  }

  async answer(me: AccessTokenClaims, id: string, dto: ReplyDto, ctx: RequestContext) {
    const t = await this.prisma.supportTicket.findUnique({ where: { id } });
    if (!t) throw new NotFoundException('Ticket not found.');
    await this.addMessage(id, me.sub, true, dto.body, 'ANSWERED', {
      type: 'support.ticket.replied',
      payload: { ticketId: id, number: t.number, parentId: t.requesterId, subject: t.subject },
    });
    await this.audit.record(
      { action: 'support.ticket_answered', actorId: me.sub, targetType: 'ticket', targetId: id },
      ctx,
    );
    return this.adminGet(id);
  }

  async setStatus(me: AccessTokenClaims, id: string, dto: StatusDto, ctx: RequestContext) {
    const res = await this.prisma.supportTicket.updateMany({
      where: { id },
      data: { status: dto.status },
    });
    if (!res.count) throw new NotFoundException('Ticket not found.');
    await this.audit.record(
      {
        action: 'support.ticket_status',
        actorId: me.sub,
        targetType: 'ticket',
        targetId: id,
        metadata: { status: dto.status },
      },
      ctx,
    );
    return this.adminGet(id);
  }

  // ---------- shared ----------

  private async addMessage(
    id: string,
    authorId: string,
    fromStaff: boolean,
    body: string,
    status: TicketStatus,
    event?: { type: 'support.ticket.replied'; payload: EventPayloads['support.ticket.replied'] },
  ) {
    const n = await this.prisma.ticketMessage.count({ where: { ticketId: id } });
    if (n >= MAX_TICKET_MESSAGES)
      throw new ConflictException({
        message: 'This ticket is full. Please open a new one.',
        code: 'TICKET_FULL',
      });
    await this.prisma.$transaction(async (tx) => {
      const m = await tx.ticketMessage.create({
        data: { ticketId: id, authorId, fromStaff, body },
      });
      await tx.supportTicket.update({
        where: { id },
        data: { status, lastMessageAt: m.createdAt },
      });
      if (event) await tx.outboxEvent.create({ data: outboxEvent(event.type, event.payload) });
    });
  }

  private async view(id: string): Promise<TicketView> {
    const t = await this.prisma.supportTicket.findUniqueOrThrow({
      where: { id },
      include: { messages: { orderBy: { createdAt: 'asc' } } },
    });
    return { ...summary(t), messages: t.messages.map(messageView) };
  }
}

/** A signed-in adult's own tickets. */
@ApiTags('support')
@ApiBearerAuth()
@Controller('support/tickets')
export class SupportController {
  constructor(private readonly support: SupportService) {}

  @Get()
  list(@Auth() me: AccessTokenClaims) {
    return this.support.mine(me);
  }

  @Post()
  open(@Auth() me: AccessTokenClaims, @Body() dto: OpenTicketDto) {
    return this.support.open(me, dto);
  }

  @Get(':id')
  get(@Auth() me: AccessTokenClaims, @Param('id', ParseUUIDPipe) id: string) {
    return this.support.get(me, id);
  }

  @Post(':id/messages')
  @HttpCode(200)
  reply(
    @Auth() me: AccessTokenClaims,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: ReplyDto,
  ) {
    return this.support.reply(me, id, dto);
  }

  @Post(':id/close')
  @HttpCode(200)
  close(@Auth() me: AccessTokenClaims, @Param('id', ParseUUIDPipe) id: string) {
    return this.support.close(me, id);
  }
}

@ApiTags('admin support')
@ApiBearerAuth()
@RequirePermissions('support.manage')
@Controller('admin/support/tickets')
export class AdminSupportController {
  constructor(private readonly support: SupportService) {}

  @Get()
  list(@Query() q: AdminListQuery) {
    return this.support.adminList(q);
  }

  @Get('counts')
  counts() {
    return this.support.counts();
  }

  @Get(':id')
  get(@Param('id', ParseUUIDPipe) id: string) {
    return this.support.adminGet(id);
  }

  @Post(':id/messages')
  @HttpCode(200)
  answer(
    @Auth() me: AccessTokenClaims,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: ReplyDto,
    @Ctx() ctx: RequestContext,
  ) {
    return this.support.answer(me, id, dto, ctx);
  }

  @Patch(':id')
  status(
    @Auth() me: AccessTokenClaims,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: StatusDto,
    @Ctx() ctx: RequestContext,
  ) {
    return this.support.setStatus(me, id, dto, ctx);
  }
}
