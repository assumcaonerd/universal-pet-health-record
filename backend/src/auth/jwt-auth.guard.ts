import { PrismaService } from '../prisma/prisma.service';
import {
  ServiceUnavailableException,
  CanActivate,
  ExecutionContext,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { Request } from 'express';

export type AuthenticatedUser = { sub: string; id: string; email: string; role: string };
export type AuthenticatedRequest = Request & { user?: AuthenticatedUser };

@Injectable()
export class JwtAuthGuard implements CanActivate {
  constructor(
    private readonly jwt: JwtService,
    private readonly prisma: PrismaService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<AuthenticatedRequest>();
    const [type, token] = request.headers.authorization?.split(' ') ?? [];
    if (type !== 'Bearer' || !token) throw new UnauthorizedException('Missing bearer token');

    try {
      const payload = await this.jwt.verifyAsync<{ sid: string; sub: string; email: string; role: string }>(
        token,
      );
      if (!payload.sid || !payload.sub) throw new UnauthorizedException();
      const active = await this.prisma.authSession
        .findFirst({
          where: { id: payload.sid, userId: payload.sub, revokedAt: null, expiresAt: { gt: new Date() } },
          select: { id: true },
        })
        .catch(() => {
          throw new ServiceUnavailableException();
        });
      if (!active) throw new UnauthorizedException();
      request.user = { sub: payload.sub, id: payload.sub, email: payload.email, role: payload.role };
      return true;
    } catch (error) {
      if (error instanceof ServiceUnavailableException) throw error;
      throw new UnauthorizedException('Invalid or expired token');
    }
  }
}
