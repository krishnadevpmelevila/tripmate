import { Module } from '@nestjs/common';
import { OtpModule } from '../otp/otp.module.js';
import { SessionsModule } from '../sessions/sessions.module.js';
import { UsersModule } from '../users/users.module.js';
import { AuthController } from './auth.controller.js';
import { AuthService } from './auth.service.js';

@Module({ imports: [SessionsModule, OtpModule, UsersModule], controllers: [AuthController], providers: [AuthService] })
export class AuthModule {}
