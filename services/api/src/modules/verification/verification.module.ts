import { Module } from '@nestjs/common';
import { DocumentsService } from './documents.service.js';
import { VerificationController } from './verification.controller.js';
import { VerificationService } from './verification.service.js';

@Module({ controllers: [VerificationController], providers: [VerificationService, DocumentsService], exports: [VerificationService] })
export class VerificationModule {}
