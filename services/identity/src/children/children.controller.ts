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
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import type { AccessTokenClaims } from '@masaqy/contracts';
import { Auth, ChildOnly, Public, RequireRole } from '../auth/guards';
import { Ctx, type RequestContext } from '../common/request-context';
import { ChildLoginDto, ConsentsDto, CreateChildDto, PinDto, UpdateChildDto } from './children.dto';
import { ChildrenService } from './children.service';

/** A parent's children. Every route checks that the child belongs to the caller. */
@ApiTags('children')
@ApiBearerAuth()
@Controller('children')
@RequireRole('PARENT')
export class ChildrenController {
  constructor(private readonly children: ChildrenService) {}

  @Get()
  list(@Auth() me: AccessTokenClaims) {
    return this.children.list(me.sub);
  }

  @Post()
  create(@Auth() me: AccessTokenClaims, @Body() dto: CreateChildDto, @Ctx() ctx: RequestContext) {
    return this.children.create(me.sub, dto, ctx);
  }

  @Get(':id')
  get(@Auth() me: AccessTokenClaims, @Param('id', ParseUUIDPipe) id: string) {
    return this.children.get(me.sub, id);
  }

  @Patch(':id')
  update(
    @Auth() me: AccessTokenClaims,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateChildDto,
    @Ctx() ctx: RequestContext,
  ) {
    return this.children.update(me.sub, id, dto, ctx);
  }

  @Delete(':id')
  @HttpCode(204)
  @ApiOperation({ summary: 'Deletes the child profile, consent history and sessions.' })
  async remove(
    @Auth() me: AccessTokenClaims,
    @Param('id', ParseUUIDPipe) id: string,
    @Ctx() ctx: RequestContext,
  ): Promise<void> {
    await this.children.remove(me.sub, id, ctx);
  }

  @Put(':id/pin')
  @HttpCode(204)
  async setPin(
    @Auth() me: AccessTokenClaims,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: PinDto,
    @Ctx() ctx: RequestContext,
  ): Promise<void> {
    await this.children.setPin(me.sub, id, dto.pin, ctx);
  }

  @Delete(':id/pin')
  @HttpCode(204)
  async removePin(
    @Auth() me: AccessTokenClaims,
    @Param('id', ParseUUIDPipe) id: string,
    @Ctx() ctx: RequestContext,
  ): Promise<void> {
    await this.children.removePin(me.sub, id, ctx);
  }

  @Get(':id/consents')
  consents(@Auth() me: AccessTokenClaims, @Param('id', ParseUUIDPipe) id: string) {
    return this.children.consents(me.sub, id);
  }

  @Put(':id/consents')
  setConsents(
    @Auth() me: AccessTokenClaims,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: ConsentsDto,
    @Ctx() ctx: RequestContext,
  ) {
    return this.children.setConsents(me.sub, id, dto, ctx);
  }

  @Post(':id/session')
  @HttpCode(200)
  @ApiOperation({ summary: 'Opens the kids space for this child on the current device.' })
  openKidsSession(
    @Auth() me: AccessTokenClaims,
    @Param('id', ParseUUIDPipe) id: string,
    @Ctx() ctx: RequestContext,
  ) {
    return this.children.openKidsSession(me.sub, id, ctx);
  }
}

@ApiTags('children')
@Controller('auth')
@Public()
export class ChildAuthController {
  constructor(private readonly children: ChildrenService) {}

  @Post('child-login')
  @HttpCode(200)
  @ApiOperation({ summary: 'A child signs in with username + picture PIN.' })
  login(@Body() dto: ChildLoginDto, @Ctx() ctx: RequestContext) {
    return this.children.childLogin(dto.username, dto.pin, ctx);
  }
}

/** Routes for the signed-in child. Child tokens only. */
@ApiTags('child')
@ApiBearerAuth()
@Controller('child')
@ChildOnly()
export class ChildSelfController {
  constructor(private readonly children: ChildrenService) {}

  @Get('me')
  me(@Auth() me: AccessTokenClaims) {
    return this.children.childMe(me.sub);
  }
}
