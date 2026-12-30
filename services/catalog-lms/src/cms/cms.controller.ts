import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Put,
  Query,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import {
  FAQ_CATEGORIES,
  SECTION_TYPES,
  type AccessTokenClaims,
  type FaqCategory,
  type SectionType,
} from '@masaqy/contracts';
import { Auth, Public, RequirePermissions } from '@masaqy/nest-common';
import { Transform } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsBoolean,
  IsDefined,
  IsIn,
  IsInt,
  IsObject,
  IsOptional,
  IsString,
  IsUUID,
  Length,
  MaxLength,
  Min,
} from 'class-validator';
import { Ctx, type RequestContext } from '../common';
import { CmsService } from './cms.service';

const trim = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value);

class FaqQuery {
  @IsOptional() @IsIn(FAQ_CATEGORIES) category?: FaqCategory;
}

class UpdatePageDto {
  @IsOptional() @Transform(trim) @IsString() @Length(1, 120) titleAr?: string;
  @IsOptional() @Transform(trim) @IsString() @MaxLength(120) titleEn?: string;
  @IsOptional() @Transform(trim) @IsString() @MaxLength(300) descriptionAr?: string;
  @IsOptional() @Transform(trim) @IsString() @MaxLength(300) descriptionEn?: string;
  @IsOptional() @IsBoolean() published?: boolean;
}

class AddSectionDto {
  @IsIn(SECTION_TYPES) type!: SectionType;
}

class UpdateSectionDto {
  /** validated per section type by the service */
  @IsOptional() @IsDefined() @IsObject() content?: Record<string, unknown>;
  @IsOptional() @IsBoolean() visible?: boolean;
}

class ReorderDto {
  @IsArray() @ArrayMaxSize(30) @IsUUID('4', { each: true }) ids!: string[];
}

class FaqDto {
  @IsIn(FAQ_CATEGORIES) category!: FaqCategory;
  @Transform(trim) @IsString() @Length(1, 300) questionAr!: string;
  @Transform(trim) @IsString() @MaxLength(300) questionEn: string = '';
  @Transform(trim) @IsString() @Length(1, 3000) answerAr!: string;
  @Transform(trim) @IsString() @MaxLength(3000) answerEn: string = '';
  @IsOptional() @IsInt() @Min(0) position: number = 0;
  @IsOptional() @IsBoolean() published: boolean = false;
}

class UpdateFaqDto {
  @IsOptional() @IsIn(FAQ_CATEGORIES) category?: FaqCategory;
  @IsOptional() @Transform(trim) @IsString() @Length(1, 300) questionAr?: string;
  @IsOptional() @Transform(trim) @IsString() @MaxLength(300) questionEn?: string;
  @IsOptional() @Transform(trim) @IsString() @Length(1, 3000) answerAr?: string;
  @IsOptional() @Transform(trim) @IsString() @MaxLength(3000) answerEn?: string;
  @IsOptional() @IsInt() @Min(0) position?: number;
  @IsOptional() @IsBoolean() published?: boolean;
}

/** What the public website reads. No token needed; only published content. */
@ApiTags('cms')
@Controller('cms')
@Public()
export class PublicCmsController {
  constructor(private readonly cms: CmsService) {}

  @Get('pages/:key')
  page(@Param('key') key: string) {
    return this.cms.publicPage(key);
  }

  @Get('faq')
  faq(@Query() q: FaqQuery) {
    return this.cms.publicFaq(q.category);
  }

  @Get('settings')
  settings() {
    return this.cms.settings();
  }
}

@ApiTags('admin cms')
@ApiBearerAuth()
@Controller('admin/cms')
@RequirePermissions('cms.manage')
export class AdminCmsController {
  constructor(private readonly cms: CmsService) {}

  @Get('pages')
  pages() {
    return this.cms.listPages();
  }

  @Get('pages/:key')
  page(@Param('key') key: string) {
    return this.cms.adminPage(key);
  }

  @Patch('pages/:key')
  updatePage(
    @Param('key') key: string,
    @Body() dto: UpdatePageDto,
    @Auth() me: AccessTokenClaims,
    @Ctx() ctx: RequestContext,
  ) {
    return this.cms.updatePage(key, dto, me.sub, ctx);
  }

  @Post('pages/:key/sections')
  addSection(
    @Param('key') key: string,
    @Body() dto: AddSectionDto,
    @Auth() me: AccessTokenClaims,
    @Ctx() ctx: RequestContext,
  ) {
    return this.cms.addSection(key, dto.type, me.sub, ctx);
  }

  @Put('pages/:key/sections/order')
  reorder(
    @Param('key') key: string,
    @Body() dto: ReorderDto,
    @Auth() me: AccessTokenClaims,
    @Ctx() ctx: RequestContext,
  ) {
    return this.cms.reorder(key, dto.ids, me.sub, ctx);
  }

  @Patch('sections/:id')
  updateSection(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateSectionDto,
    @Auth() me: AccessTokenClaims,
    @Ctx() ctx: RequestContext,
  ) {
    return this.cms.updateSection(id, dto, me.sub, ctx);
  }

  @Delete('sections/:id')
  @HttpCode(204)
  async deleteSection(
    @Param('id', ParseUUIDPipe) id: string,
    @Auth() me: AccessTokenClaims,
    @Ctx() ctx: RequestContext,
  ) {
    await this.cms.deleteSection(id, me.sub, ctx);
  }

  @Get('faq')
  faq() {
    return this.cms.adminFaq();
  }

  @Post('faq')
  createFaq(@Body() dto: FaqDto, @Auth() me: AccessTokenClaims, @Ctx() ctx: RequestContext) {
    return this.cms.createFaq(dto, me.sub, ctx);
  }

  @Patch('faq/:id')
  updateFaq(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateFaqDto,
    @Auth() me: AccessTokenClaims,
    @Ctx() ctx: RequestContext,
  ) {
    return this.cms.updateFaq(id, dto, me.sub, ctx);
  }

  @Delete('faq/:id')
  @HttpCode(204)
  async deleteFaq(
    @Param('id', ParseUUIDPipe) id: string,
    @Auth() me: AccessTokenClaims,
    @Ctx() ctx: RequestContext,
  ) {
    await this.cms.deleteFaq(id, me.sub, ctx);
  }

  @Get('settings')
  settings() {
    return this.cms.settings();
  }

  /** validated by the service (zod) */
  @Put('settings')
  updateSettings(
    @Body() body: Record<string, unknown>,
    @Auth() me: AccessTokenClaims,
    @Ctx() ctx: RequestContext,
  ) {
    return this.cms.updateSettings(body, me.sub, ctx);
  }
}
