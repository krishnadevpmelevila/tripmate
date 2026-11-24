import { Module } from '@nestjs/common';
import { SessionService } from './session.service.js';
import { StepUpService } from './step-up.service.js';
import { TokenService } from './token.service.js';

@Module({ providers: [TokenService, SessionService, StepUpService], exports: [TokenService, SessionService, StepUpService] })
export class SessionsModule {}
