import {
  Body,
  Controller,
  Delete,
  Get,
  Header,
  Param,
  ParseUUIDPipe,
  Post,
  Req,
  UseGuards,
} from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { JwtAuthGuard, AuthenticatedRequest } from '../auth/jwt-auth.guard';
import { VerifiedEmailGuard } from '../auth/verified-email.guard';
import { AccessGrantsService } from './access-grants.service';
import { CreateAccessGrantDto } from './dto/create-access-grant.dto';
import { ResolveDto } from './dto/resolve.dto';

@Controller('access-grants')
@UseGuards(JwtAuthGuard, VerifiedEmailGuard)
export class AccessGrantsController {
  constructor(private readonly grants: AccessGrantsService) {}
  @Post('pets/:petId')
  @Header('Cache-Control', 'no-store')
  create(@Req() req: AuthenticatedRequest, @Param('petId') petId: string, @Body() dto: CreateAccessGrantDto) {
    return this.grants.create(req.user!.sub, petId, dto);
  }
  @Get('pets/:petId')
  list(@Req() req: AuthenticatedRequest, @Param('petId') petId: string) {
    return this.grants.list(req.user!.sub, petId);
  }
  @Post('resolve')
  @Throttle({ default: { limit: 12, ttl: 60000 } })
  @Header('Cache-Control', 'no-store')
  resolve(@Req() req: AuthenticatedRequest, @Body() dto: ResolveDto) {
    return this.grants.resolve(req.user!.sub, dto);
  }
  @Post('status')
  @Header('Cache-Control', 'no-store')
  status(@Req() req: AuthenticatedRequest, @Body() dto: ResolveDto) {
    return this.grants.status(req.user!.sub, dto);
  }
  @Post('attachments/:id')
  @Throttle({ default: { limit: 16, ttl: 60000 } })
  @Header('Cache-Control', 'no-store')
  download(
    @Req() req: AuthenticatedRequest,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: ResolveDto,
  ) {
    return this.grants.download(req.user!.sub, dto, id);
  }
  @Delete(':grantId')
  revoke(@Req() req: AuthenticatedRequest, @Param('grantId') id: string) {
    return this.grants.revoke(req.user!.sub, id);
  }
}
