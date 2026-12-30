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
import type { AccessTokenClaims } from '@masaqy/contracts';
import { AuditService } from '../audit/audit.service';
import { AuthService } from '../auth/auth.service';
import { ChangePasswordDto } from '../auth/dto';
import { Auth, RequirePermissions } from '../auth/guards';
import { Ctx, type RequestContext } from '../common/request-context';
import {
  AuditQueryDto,
  InviteStaffDto,
  SetRolesDto,
  SetStatusDto,
  UpdateMeDto,
  UserListQueryDto,
} from './users.dto';
import { UsersService } from './users.service';
import { ChildrenService } from '../children/children.service';

@ApiTags('me')
@ApiBearerAuth()
@Controller('me')
export class MeController {
  constructor(
    private readonly users: UsersService,
    private readonly auth: AuthService,
  ) {}

  @Get()
  me(@Auth() claims: AccessTokenClaims) {
    return this.users.me(claims.sub);
  }

  @Patch()
  update(@Auth() claims: AccessTokenClaims, @Body() dto: UpdateMeDto, @Ctx() ctx: RequestContext) {
    return this.users.updateMe(claims.sub, dto, ctx);
  }

  @Post('change-password')
  @HttpCode(200)
  changePassword(
    @Auth() claims: AccessTokenClaims,
    @Body() dto: ChangePasswordDto,
    @Ctx() ctx: RequestContext,
  ) {
    return this.auth.changePassword(
      claims.sub,
      claims.sid,
      dto.currentPassword,
      dto.newPassword,
      ctx,
    );
  }

  @Get('sessions')
  sessions(@Auth() claims: AccessTokenClaims) {
    return this.users.mySessions(claims.sub, claims.sid);
  }

  @Delete('sessions/:id')
  @HttpCode(204)
  async revokeSession(
    @Auth() claims: AccessTokenClaims,
    @Param('id', ParseUUIDPipe) id: string,
    @Ctx() ctx: RequestContext,
  ): Promise<void> {
    await this.users.revokeMySession(claims.sub, id, ctx);
  }
}

@ApiTags('admin')
@ApiBearerAuth()
@Controller('admin')
export class AdminController {
  constructor(
    private readonly users: UsersService,
    private readonly audit: AuditService,
    private readonly children: ChildrenService,
  ) {}

  @Get('users')
  @RequirePermissions('users.read')
  list(@Query() q: UserListQueryDto) {
    return this.users.list(q);
  }

  /** A parent's children, for enrolling one in a group. Every lookup is audited (child data). */
  @Get('users/:id/children')
  @RequirePermissions('enrollments.manage')
  async childrenOf(
    @Param('id', ParseUUIDPipe) id: string,
    @Auth() me: AccessTokenClaims,
    @Ctx() ctx: RequestContext,
  ) {
    const rows = await this.children.listForStaff(id);
    await this.audit.record(
      { action: 'children.listed_by_staff', actorId: me.sub, targetType: 'user', targetId: id },
      ctx,
    );
    return rows;
  }

  @Get('users/:id')
  @RequirePermissions('users.read')
  get(@Param('id', ParseUUIDPipe) id: string) {
    return this.users.get(id);
  }

  @Post('users')
  @RequirePermissions('users.manage')
  invite(
    @Auth() actor: AccessTokenClaims,
    @Body() dto: InviteStaffDto,
    @Ctx() ctx: RequestContext,
  ) {
    return this.users.inviteStaff(actor, dto, ctx);
  }

  @Patch('users/:id/status')
  @RequirePermissions('users.manage')
  setStatus(
    @Auth() actor: AccessTokenClaims,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: SetStatusDto,
    @Ctx() ctx: RequestContext,
  ) {
    return this.users.setStatus(actor, id, dto.status, ctx);
  }

  @Put('users/:id/roles')
  @RequirePermissions('roles.manage')
  setRoles(
    @Auth() actor: AccessTokenClaims,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: SetRolesDto,
    @Ctx() ctx: RequestContext,
  ) {
    return this.users.setRoles(actor, id, dto.roles, ctx);
  }

  @Get('audit-logs')
  @RequirePermissions('audit.read')
  auditLogs(@Query() q: AuditQueryDto) {
    return this.audit.list(q);
  }
}
