import { Body, Controller, Get, HttpCode, Post } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { Ctx, type RequestContext } from '../common/request-context';
import { AuthService } from './auth.service';
import { EmailDto, LoginDto, RefreshDto, RegisterDto, ResetPasswordDto, TokenDto } from './dto';
import { Public } from './guards';
import { TokenService } from './token.service';

@ApiTags('auth')
@Controller('auth')
@Public()
export class AuthController {
  constructor(private readonly auth: AuthService) {}

  @Post('register')
  @HttpCode(202)
  @ApiOperation({ summary: 'Parent sign-up. Always 202; a verification email follows.' })
  register(@Body() dto: RegisterDto, @Ctx() ctx: RequestContext) {
    return this.auth.register(dto, ctx);
  }

  @Post('verify-email')
  @HttpCode(200)
  verifyEmail(@Body() dto: TokenDto, @Ctx() ctx: RequestContext) {
    return this.auth.verifyEmail(dto.token, ctx);
  }

  @Post('resend-verification')
  @HttpCode(202)
  resend(@Body() dto: EmailDto) {
    return this.auth.resendVerification(dto.email);
  }

  @Post('login')
  @HttpCode(200)
  login(@Body() dto: LoginDto, @Ctx() ctx: RequestContext) {
    return this.auth.login(dto.email, dto.password, ctx);
  }

  @Post('refresh')
  @HttpCode(200)
  @ApiOperation({ summary: 'Rotates the refresh token. Reusing an old one ends the session.' })
  refresh(@Body() dto: RefreshDto, @Ctx() ctx: RequestContext) {
    return this.auth.refresh(dto.refreshToken, ctx);
  }

  @Post('logout')
  @HttpCode(204)
  async logout(@Body() dto: RefreshDto, @Ctx() ctx: RequestContext): Promise<void> {
    await this.auth.logout(dto.refreshToken, ctx);
  }

  @Post('forgot-password')
  @HttpCode(202)
  forgot(@Body() dto: EmailDto, @Ctx() ctx: RequestContext) {
    return this.auth.forgotPassword(dto.email, ctx);
  }

  @Post('reset-password')
  @HttpCode(200)
  @ApiOperation({ summary: 'Sets a new password from a reset or staff-invite link.' })
  reset(@Body() dto: ResetPasswordDto, @Ctx() ctx: RequestContext) {
    return this.auth.resetPassword(dto.token, dto.password, ctx);
  }
}

@ApiTags('auth')
@Controller('.well-known')
@Public()
export class JwksController {
  constructor(private readonly tokens: TokenService) {}

  /** Public key for other services (gateway, lms...) to verify access tokens. */
  @Get('jwks.json')
  jwks() {
    return this.tokens.jwks();
  }
}
