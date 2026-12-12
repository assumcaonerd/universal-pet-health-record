import { Global, Module } from '@nestjs/common';
import { JwtModule } from '@nestjs/jwt';
import { UsersModule } from '../users/users.module';
import { AuthController } from './auth.controller';
import { AuthService } from './auth.service';
import { JwtAuthGuard } from './jwt-auth.guard';
import { TotpService } from './totp.service';
import { VerifiedEmailGuard } from './verified-email.guard';

if (
  !['development', 'test'].includes(process.env.NODE_ENV ?? '') &&
  (!process.env.JWT_SECRET ||
    process.env.JWT_SECRET.length < 32 ||
    process.env.JWT_SECRET.startsWith('change-me') || process.env.JWT_SECRET.startsWith('dev-only'))
) {
  throw new Error('Configure JWT_SECRET for production');
}

@Global()
@Module({
  imports: [
    UsersModule,
    JwtModule.register({
      global: true,
      secret: process.env.JWT_SECRET || 'dev-only-change-me',
      signOptions: { expiresIn: '1h' },
    }),
  ],
  controllers: [AuthController],
  providers: [AuthService, JwtAuthGuard, TotpService, VerifiedEmailGuard],
  exports: [JwtAuthGuard, TotpService, VerifiedEmailGuard],
})
export class AuthModule {}
