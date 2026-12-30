import { Body, Controller, HttpCode, Param, ParseUUIDPipe, Post, UseGuards } from '@nestjs/common';
import { ApiExcludeController } from '@nestjs/swagger';
import { InternalKeyGuard, Public } from '@masaqy/nest-common';
import { SeatService } from './seat.service';

type JsonBody = Record<string, unknown>;

/**
 * Seat holds for online checkout. Called only by the billing service: not in the gateway's
 * route table, and guarded by the shared INTERNAL_API_KEY (ADR 0016).
 */
@ApiExcludeController()
@Public()
@UseGuards(InternalKeyGuard)
@Controller('internal/enrollments')
export class InternalSeatController {
  constructor(private readonly seats: SeatService) {}

  @Post('reserve')
  @HttpCode(200)
  reserve(@Body() body: JsonBody) {
    return this.seats.reserve(body);
  }

  @Post(':id/confirm')
  @HttpCode(200)
  confirm(@Param('id', ParseUUIDPipe) id: string, @Body() body: JsonBody) {
    return this.seats.confirm(id, body);
  }

  @Post(':id/release')
  @HttpCode(200)
  release(@Param('id', ParseUUIDPipe) id: string, @Body() body: JsonBody) {
    return this.seats.release(id, body);
  }
}
