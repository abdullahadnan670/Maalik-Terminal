import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Post,
} from '@nestjs/common';
import { ApiBearerAuth, ApiCreatedResponse, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import type { AuthenticatedUser } from '../auth/auth.types';
import { CurrentUser } from '../auth/current-user.decorator';
import { ApplyAgentDto } from './apply-agent.dto';
import { AgentsService } from './agents.service';

@Controller('agents')
@ApiTags('Agents')
@ApiBearerAuth()
export class AgentsController {
  constructor(private readonly agentsService: AgentsService) {}

  @Get('me')
  getCurrentApplication(@CurrentUser() user: AuthenticatedUser) {
    return this.agentsService.getCurrentApplication(user.id);
  }

  @Post('apply')
  @HttpCode(HttpStatus.CREATED)
  @Throttle({ default: { limit: 3, ttl: 60_000 } })
  @ApiCreatedResponse({ description: 'Creates a pending agent application' })
  apply(@CurrentUser() user: AuthenticatedUser, @Body() dto: ApplyAgentDto) {
    return this.agentsService.apply(user.id, dto);
  }
}
