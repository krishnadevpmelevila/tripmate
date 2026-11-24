import { Module } from '@nestjs/common';
import { OtpModule } from '../otp/otp.module.js';
import { SessionsModule } from '../sessions/sessions.module.js';
import { AccountDeletionService } from './account-deletion.service.js';
import { BlocksService } from './blocks.service.js';
import { EmailService } from './email.service.js';
import { EmergencyContactsService } from './emergency-contacts.service.js';
import { MeService } from './me.service.js';
import { SavedLocationsService } from './saved-locations.service.js';
import { UsersController } from './users.controller.js';

@Module({
  imports: [SessionsModule, OtpModule],
  controllers: [UsersController],
  providers: [MeService, SavedLocationsService, EmergencyContactsService, BlocksService, EmailService, AccountDeletionService],
  exports: [MeService, AccountDeletionService],
})
export class UsersModule {}
