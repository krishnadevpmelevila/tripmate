import { Body, Controller, Get, Param, Post } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import type { DocumentSummary, UploadIntent, VerificationOverview } from '@tripmate/types';
import { documentCompleteBody, documentUploadIntentBody, uuid, type DocumentCompleteBody, type DocumentUploadIntentBody } from '@tripmate/validation';
import type { AuthUser, RequestContext } from '../../common/auth/auth.types.js';
import { CurrentUser, ReqContext } from '../../common/auth/decorators.js';
import { DocumentsService } from './documents.service.js';
import { VerificationService } from './verification.service.js';

@ApiTags('verification')
@ApiBearerAuth()
@Controller()
export class VerificationController {
  constructor(
    private readonly verification: VerificationService,
    private readonly documents: DocumentsService,
  ) {}

  @Get('verification')
  overview(@CurrentUser() user: AuthUser): Promise<VerificationOverview> {
    return this.verification.overview(user.userId);
  }

  @Get('documents')
  list(@CurrentUser() user: AuthUser): Promise<DocumentSummary[]> {
    return this.documents.list(user.userId);
  }

  /** Step 1: get a one-time upload URL bound to the file's type and SHA-256. */
  @Post('documents/uploads')
  createUpload(@CurrentUser() user: AuthUser, @Body({ schema: documentUploadIntentBody }) body: DocumentUploadIntentBody): Promise<UploadIntent> {
    return this.documents.createUpload(user.userId, body);
  }

  /** Step 2: after uploading, confirm so the server can validate the file and queue it for review. */
  @Post('documents')
  complete(
    @CurrentUser() user: AuthUser,
    @Body({ schema: documentCompleteBody }) body: DocumentCompleteBody,
    @ReqContext() ctx: RequestContext,
  ): Promise<DocumentSummary> {
    return this.documents.complete(user.userId, body, ctx);
  }

  @Get('documents/:id/file')
  file(@CurrentUser() user: AuthUser, @Param('id', { schema: uuid }) id: string) {
    return this.documents.downloadUrl(user.userId, id);
  }
}
