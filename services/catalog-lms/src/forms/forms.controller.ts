import {
  Body,
  Controller,
  Get,
  HttpCode,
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
  AGE_GROUPS,
  CONTACT_TOPICS,
  INSTITUTION_TYPES,
  REQUEST_STATUSES,
  type AccessTokenClaims,
  type AgeGroup,
  type ContactTopic,
  type InstitutionType,
  type RequestStatus,
} from '@masaqy/contracts';
import { Auth, outboxEvent, Public, RequirePermissions } from '@masaqy/nest-common';
import { Transform, Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  ArrayUnique,
  IsArray,
  IsEmail,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Length,
  Matches,
  Max,
  MaxLength,
  Min,
} from 'class-validator';
import { AuditService, Ctx, page, PrismaService, type RequestContext } from '../common';

const trim = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value);
const lower = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim().toLowerCase() : value;
const E164 = /^\+[1-9]\d{7,14}$/;

/**
 * Bots fill every field. Real visitors never see "website" (it is hidden on the page),
 * so a filled one means spam: we answer 202 like normal and store nothing.
 */
class Honeypot {
  @IsOptional() @IsString() @MaxLength(200) website?: string;
}

class PartnershipDto extends Honeypot {
  @Transform(trim) @IsString() @Length(2, 150) institutionName!: string;
  @IsIn(INSTITUTION_TYPES) institutionType!: InstitutionType;
  @Transform(trim) @IsString() @Length(2, 80) city!: string;
  @Transform(trim) @IsString() @Length(2, 120) contactName!: string;
  @Transform(trim)
  @Matches(E164, { message: 'phone must be in international format, like +966501234567' })
  phone!: string;
  @Transform(lower) @IsEmail() @MaxLength(254) email!: string;
  @Type(() => Number) @IsInt() @Min(1) @Max(100000) approxChildren!: number;
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(4)
  @ArrayUnique()
  @IsIn(AGE_GROUPS, { each: true })
  ageGroups!: AgeGroup[];
  @Transform(trim) @IsString() @Length(2, 120) programType!: string;
  @Transform(trim) @IsString() @Length(10, 2000) message!: string;
}

class ContactDto extends Honeypot {
  @Transform(trim) @IsString() @Length(2, 120) name!: string;
  @Transform(lower) @IsEmail() @MaxLength(254) email!: string;
  @IsOptional()
  @Transform(trim)
  @Matches(E164, { message: 'phone must be in international format, like +966501234567' })
  phone?: string;
  @IsIn(CONTACT_TOPICS) topic!: ContactTopic;
  @Transform(trim) @IsString() @Length(10, 3000) message!: string;
}

class ListQuery {
  @IsOptional() @IsIn(REQUEST_STATUSES) status?: RequestStatus;
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(100) take: number = 25;
  @IsOptional() @IsUUID() cursor?: string;
}

class UpdateRequestDto {
  @IsOptional() @IsIn(REQUEST_STATUSES) status?: RequestStatus;
  @IsOptional() @Transform(trim) @IsString() @MaxLength(4000) notes?: string;
}

const ACCEPTED = { status: 'received' } as const;

@Injectable()
export class FormsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  async partnership(dto: PartnershipDto, ctx: RequestContext) {
    if (dto.website) return ACCEPTED;
    const { website: _hp, ...data } = dto;
    // the notifications service tells the team by email (ADR 0017)
    await this.prisma.$transaction(async (tx) => {
      const row = await tx.partnershipRequest.create({ data: { ...data, ip: ctx.ip } });
      await tx.outboxEvent.create({
        data: outboxEvent('cms.form.submitted', { formId: row.id, kind: 'partnership' }),
      });
    });
    return ACCEPTED;
  }

  async contact(dto: ContactDto, ctx: RequestContext) {
    if (dto.website) return ACCEPTED;
    const { website: _hp, ...data } = dto;
    await this.prisma.$transaction(async (tx) => {
      const row = await tx.contactMessage.create({ data: { ...data, ip: ctx.ip } });
      await tx.outboxEvent.create({
        data: outboxEvent('cms.form.submitted', { formId: row.id, kind: 'contact' }),
      });
    });
    return ACCEPTED;
  }

  async listPartnerships(q: ListQuery) {
    const rows = await this.prisma.partnershipRequest.findMany({
      where: { status: q.status },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      take: q.take + 1,
      ...(q.cursor ? { cursor: { id: q.cursor }, skip: 1 } : {}),
      omit: { ip: true },
    });
    return page(rows, q.take);
  }

  async getPartnership(id: string) {
    const row = await this.prisma.partnershipRequest.findUnique({
      where: { id },
      omit: { ip: true },
    });
    if (!row) throw new NotFoundException('Request not found.');
    return row;
  }

  async updatePartnership(id: string, dto: UpdateRequestDto, actorId: string, ctx: RequestContext) {
    await this.getPartnership(id);
    const row = await this.prisma.partnershipRequest.update({
      where: { id },
      data: dto,
      omit: { ip: true },
    });
    await this.audit.record(
      {
        action: 'forms.partnership_updated',
        actorId,
        targetType: 'partnership',
        targetId: id,
        metadata: { status: dto.status ?? null, notes: dto.notes !== undefined },
      },
      ctx,
    );
    return row;
  }

  async listMessages(q: ListQuery) {
    const rows = await this.prisma.contactMessage.findMany({
      where: { status: q.status },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      take: q.take + 1,
      ...(q.cursor ? { cursor: { id: q.cursor }, skip: 1 } : {}),
      omit: { ip: true },
    });
    return page(rows, q.take);
  }

  async getMessage(id: string) {
    const row = await this.prisma.contactMessage.findUnique({ where: { id }, omit: { ip: true } });
    if (!row) throw new NotFoundException('Message not found.');
    return row;
  }

  async updateMessage(id: string, dto: UpdateRequestDto, actorId: string, ctx: RequestContext) {
    await this.getMessage(id);
    const row = await this.prisma.contactMessage.update({
      where: { id },
      data: dto,
      omit: { ip: true },
    });
    await this.audit.record(
      {
        action: 'forms.message_updated',
        actorId,
        targetType: 'contact',
        targetId: id,
        metadata: { status: dto.status ?? null, notes: dto.notes !== undefined },
      },
      ctx,
    );
    return row;
  }
}

@ApiTags('forms')
@Controller('forms')
@Public()
export class PublicFormsController {
  constructor(private readonly forms: FormsService) {}

  @Post('partnership')
  @HttpCode(202)
  partnership(@Body() dto: PartnershipDto, @Ctx() ctx: RequestContext) {
    return this.forms.partnership(dto, ctx);
  }

  @Post('contact')
  @HttpCode(202)
  contact(@Body() dto: ContactDto, @Ctx() ctx: RequestContext) {
    return this.forms.contact(dto, ctx);
  }
}

@ApiTags('admin forms')
@ApiBearerAuth()
@Controller('admin/forms')
export class AdminFormsController {
  constructor(private readonly forms: FormsService) {}

  @Get('partnerships')
  @RequirePermissions('partnerships.manage')
  partnerships(@Query() q: ListQuery) {
    return this.forms.listPartnerships(q);
  }

  @Get('partnerships/:id')
  @RequirePermissions('partnerships.manage')
  partnership(@Param('id', ParseUUIDPipe) id: string) {
    return this.forms.getPartnership(id);
  }

  @Patch('partnerships/:id')
  @RequirePermissions('partnerships.manage')
  updatePartnership(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateRequestDto,
    @Auth() me: AccessTokenClaims,
    @Ctx() ctx: RequestContext,
  ) {
    return this.forms.updatePartnership(id, dto, me.sub, ctx);
  }

  @Get('messages')
  @RequirePermissions('support.manage')
  messages(@Query() q: ListQuery) {
    return this.forms.listMessages(q);
  }

  @Get('messages/:id')
  @RequirePermissions('support.manage')
  message(@Param('id', ParseUUIDPipe) id: string) {
    return this.forms.getMessage(id);
  }

  @Patch('messages/:id')
  @RequirePermissions('support.manage')
  updateMessage(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateRequestDto,
    @Auth() me: AccessTokenClaims,
    @Ctx() ctx: RequestContext,
  ) {
    return this.forms.updateMessage(id, dto, me.sub, ctx);
  }
}
