import { Body, Controller, Get, HttpCode, Param, ParseUUIDPipe, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import type { AccessTokenClaims } from '@masaqy/contracts';
import { Auth, Public, RequirePermissions } from '@masaqy/nest-common';
import { Ctx, type RequestContext } from './common';
import { OrdersService } from './orders.service';

type JsonBody = Record<string, unknown>;

/** A signed-in parent's checkout and orders. Every order is scoped to its parent (token sub). */
@ApiTags('billing')
@ApiBearerAuth()
@Controller('billing')
export class BillingController {
  constructor(private readonly orders: OrdersService) {}

  @Post('checkout')
  @HttpCode(200)
  checkout(@Auth() me: AccessTokenClaims, @Body() body: JsonBody, @Ctx() ctx: RequestContext) {
    return this.orders.checkout(me, body, ctx);
  }

  @Get('orders')
  mine(@Auth() me: AccessTokenClaims) {
    return this.orders.mine(me);
  }

  @Get('orders/:id')
  get(@Auth() me: AccessTokenClaims, @Param('id', ParseUUIDPipe) id: string) {
    return this.orders.get(me, id);
  }

  /** after the payment page: ask Moyasar for the result */
  @Post('orders/:id/refresh')
  @HttpCode(200)
  refresh(@Auth() me: AccessTokenClaims, @Param('id', ParseUUIDPipe) id: string) {
    return this.orders.refresh(me, id);
  }

  @Post('orders/:id/cancel')
  @HttpCode(200)
  cancel(
    @Auth() me: AccessTokenClaims,
    @Param('id', ParseUUIDPipe) id: string,
    @Ctx() ctx: RequestContext,
  ) {
    return this.orders.cancelPending(me, id, ctx);
  }
}

/** Moyasar's webhook. Public; the secret token and the event id are checked in the service. */
@ApiTags('billing')
@Controller('billing/webhooks')
@Public()
export class WebhookController {
  constructor(private readonly orders: OrdersService) {}

  @Post('moyasar')
  @HttpCode(200)
  moyasar(@Body() body: JsonBody) {
    return this.orders.webhook(body);
  }
}

/** Payments for staff: payments.read to look, payments.refund to refund. Trainers have neither. */
@ApiTags('admin billing')
@ApiBearerAuth()
@Controller('admin/billing')
export class AdminBillingController {
  constructor(private readonly orders: OrdersService) {}

  @Get('orders')
  @RequirePermissions('payments.read')
  list(@Query() q: JsonBody) {
    return this.orders.adminList(q);
  }

  @Get('orders/:id')
  @RequirePermissions('payments.read')
  get(@Param('id', ParseUUIDPipe) id: string) {
    return this.orders.adminGet(id);
  }

  @Post('orders/:id/refund')
  @HttpCode(200)
  @RequirePermissions('payments.refund')
  refund(
    @Auth() me: AccessTokenClaims,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: JsonBody,
    @Ctx() ctx: RequestContext,
  ) {
    return this.orders.refund(me, id, body, ctx);
  }
}
