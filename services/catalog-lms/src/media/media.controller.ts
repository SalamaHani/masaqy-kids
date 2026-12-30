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
  Query,
  Res,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiBearerAuth, ApiConsumes, ApiTags } from '@nestjs/swagger';
import { MEDIA_MAX_BYTES, type AccessTokenClaims } from '@masaqy/contracts';
import { Auth, Public, RequirePermissions } from '@masaqy/nest-common';
import { Transform, Type } from 'class-transformer';
import { IsInt, IsOptional, IsString, IsUUID, Length, Max, MaxLength, Min } from 'class-validator';
import type { Response } from 'express';
import { memoryStorage } from 'multer';
import { Ctx, type RequestContext } from '../common';
import { MediaService } from './media.service';

const trim = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value);

class UploadDto {
  @Transform(trim) @IsString() @Length(1, 200) altAr!: string;
  @IsOptional() @Transform(trim) @IsString() @MaxLength(200) altEn: string = '';
}

class AltDto {
  @IsOptional() @Transform(trim) @IsString() @Length(1, 200) altAr?: string;
  @IsOptional() @Transform(trim) @IsString() @MaxLength(200) altEn?: string;
}

class ListQuery {
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(100) take: number = 40;
  @IsOptional() @IsUUID() cursor?: string;
}

/** Images on the public site. Ids never change, so responses are cached for a long time. */
@ApiTags('media')
@Controller('media')
@Public()
export class PublicMediaController {
  constructor(private readonly media: MediaService) {}

  @Get(':id')
  async get(@Param('id', ParseUUIDPipe) id: string, @Res() res: Response) {
    const { asset, stream } = await this.media.open(id);
    res.setHeader('Content-Type', asset.mime);
    res.setHeader('Content-Length', String(asset.size));
    res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
    res.setHeader('Content-Disposition', 'inline');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    stream.pipe(res);
  }
}

@ApiTags('admin cms')
@ApiBearerAuth()
@Controller('admin/cms/media')
@RequirePermissions('cms.manage')
export class AdminMediaController {
  constructor(private readonly media: MediaService) {}

  @Get()
  list(@Query() q: ListQuery) {
    return this.media.list(q.take, q.cursor);
  }

  @Post()
  @ApiConsumes('multipart/form-data')
  @UseInterceptors(
    FileInterceptor('file', {
      storage: memoryStorage(),
      limits: { fileSize: MEDIA_MAX_BYTES, files: 1, fields: 5 },
    }),
  )
  upload(
    @UploadedFile() file: Express.Multer.File | undefined,
    @Body() dto: UploadDto,
    @Auth() me: AccessTokenClaims,
    @Ctx() ctx: RequestContext,
  ) {
    return this.media.upload(file, dto, me.sub, ctx);
  }

  @Patch(':id')
  update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: AltDto,
    @Auth() me: AccessTokenClaims,
    @Ctx() ctx: RequestContext,
  ) {
    return this.media.updateAlt(id, dto, me.sub, ctx);
  }

  @Delete(':id')
  @HttpCode(204)
  async remove(
    @Param('id', ParseUUIDPipe) id: string,
    @Auth() me: AccessTokenClaims,
    @Ctx() ctx: RequestContext,
  ) {
    await this.media.remove(id, me.sub, ctx);
  }
}
