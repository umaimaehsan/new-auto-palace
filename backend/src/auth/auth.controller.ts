import { Body, Controller, Get, HttpCode, Post } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { AuthService } from './auth.service';
import { ChangePasswordDto, ForgotPasswordDto, LoginDto, ResetWithTokenDto } from './dto/auth.dto';
import { AllowMustChangePassword, Public } from '../common/decorators/public.decorator';
import { Actor, CurrentUser } from '../common/decorators/current-user.decorator';
import { AuthenticatedUser, RequestActor } from '../common/interfaces/authenticated-user';
import { WORKSTATIONS } from './workstations';
import { PasswordResetService } from './password-reset.service';

@ApiTags('Auth')
@Controller('auth')
export class AuthController {
  constructor(private readonly auth: AuthService, private readonly passwordReset: PasswordResetService) {}

  /** Brute-force protection: limited per IP (LOGIN_THROTTLE_LIMIT per minute, default 10). */
  @Public()
  @Post('login')
  @HttpCode(200)
  @Throttle({ default: { limit: () => Number(process.env.LOGIN_THROTTLE_LIMIT ?? 10), ttl: 60_000 } })
  login(@Body() dto: LoginDto, @Actor() actor: RequestActor) {
    return this.auth.login(dto, actor);
  }

  @Public()
  @Post('forgot-password')
  @HttpCode(200)
  @Throttle({ default: { limit: () => Number(process.env.FORGOT_THROTTLE_LIMIT ?? 5), ttl: 15 * 60_000 } })
  forgotPassword(@Body() dto: ForgotPasswordDto, @Actor() actor: RequestActor) {
    return this.passwordReset.request(dto.identifier, actor);
  }

  @Public()
  @Post('reset-password')
  @HttpCode(200)
  @Throttle({ default: { limit: 10, ttl: 15 * 60_000 } })
  resetPassword(@Body() dto: ResetWithTokenDto, @Actor() actor: RequestActor) {
    return this.passwordReset.reset(dto.token, dto.password, actor);
  }

  @Public()
  @Get('workstations')
  workstations() {
    return WORKSTATIONS;
  }

  @ApiBearerAuth()
  @AllowMustChangePassword()
  @Get('me')
  me(@CurrentUser() user: AuthenticatedUser) {
    return this.auth.me(user);
  }

  @ApiBearerAuth()
  @AllowMustChangePassword()
  @Post('logout')
  @HttpCode(200)
  logout(@CurrentUser() user: AuthenticatedUser, @Actor() actor: RequestActor) {
    return this.auth.logout(user, actor);
  }

  @ApiBearerAuth()
  @AllowMustChangePassword()
  @Post('change-password')
  @HttpCode(200)
  changePassword(@CurrentUser() user: AuthenticatedUser, @Body() dto: ChangePasswordDto, @Actor() actor: RequestActor) {
    return this.auth.changePassword(user, dto, actor);
  }
}
