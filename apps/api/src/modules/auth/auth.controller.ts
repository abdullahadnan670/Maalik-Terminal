import { Controller, Body, HttpCode, HttpStatus, Post } from '@nestjs/common';
import { ApiBearerAuth, ApiOkResponse, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { AllowUnregisteredUser } from './auth.decorators';
import { CurrentIdentity, CurrentUser } from './current-user.decorator';
import type { AuthenticatedUser, FirebaseIdentity } from './auth.types';
import { AuthService } from './auth.service';
import { CreateSessionDto } from './create-session.dto';

@Controller('auth')
@ApiTags('Auth')
@ApiBearerAuth()
export class AuthController {
  constructor(private readonly authService: AuthService) {}

  @Post('session')
  @HttpCode(HttpStatus.OK)
  @AllowUnregisteredUser()
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  @ApiOkResponse({ description: 'Creates or retrieves the signed-in user' })
  createSession(
    @CurrentIdentity() identity: FirebaseIdentity,
    @CurrentUser() existingUser: AuthenticatedUser | undefined,
    @Body() _body: CreateSessionDto,
  ) {
    void _body;
    return this.authService.createSession(identity, existingUser);
  }
}
