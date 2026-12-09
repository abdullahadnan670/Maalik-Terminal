import { Controller, Get } from '@nestjs/common';
import { ApiOkResponse, ApiTags } from '@nestjs/swagger';
import { Public } from './modules/auth/auth.decorators';

@ApiTags('App')
@Controller()
@Public()
export class AppController {
  @Get()
  @ApiOkResponse({ description: 'API root' })
  getRoot() {
    return { name: 'Maalik Terminal API', status: 'ok' };
  }
}
