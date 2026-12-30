import { Controller, Get, HttpCode, Param, ParseUUIDPipe, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import type { AccessTokenClaims, NotificationPage } from '@masaqy/contracts';
import { Auth } from '@masaqy/nest-common';
import { NotificationsService } from './notifications.service';

/**
 * The signed-in adult's own inbox (parents, trainers, staff). Every query is scoped to the
 * token's user id; there is no way to name another user.
 */
@ApiTags('notifications')
@ApiBearerAuth()
@Controller('notifications')
export class NotificationsController {
  constructor(private readonly notifications: NotificationsService) {}

  @Get()
  list(
    @Auth() me: AccessTokenClaims,
    @Query('cursor') cursor?: string,
    @Query('limit') limit?: string,
  ): Promise<NotificationPage> {
    return this.notifications.list(me.sub, { cursor, limit });
  }

  @Get('unread-count')
  async unreadCount(@Auth() me: AccessTokenClaims) {
    return { unread: await this.notifications.unread(me.sub) };
  }

  @Post('read-all')
  @HttpCode(200)
  readAll(@Auth() me: AccessTokenClaims) {
    return this.notifications.markAllRead(me.sub);
  }

  @Post(':id/read')
  @HttpCode(200)
  read(@Auth() me: AccessTokenClaims, @Param('id', ParseUUIDPipe) id: string) {
    return this.notifications.markRead(me.sub, id);
  }
}
