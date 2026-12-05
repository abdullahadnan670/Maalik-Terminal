import { Controller, Get } from '@nestjs/common';
import { ApiOkResponse, ApiTags } from '@nestjs/swagger';

@ApiTags('App')
@Controller()
export class AppController {
  @Get()
  @ApiOkResponse({ description: 'API root' })
  getRoot() {
    return { name: 'Maalik Terminal API', status: 'ok' };
  }
}
