import { Body, Controller, Delete, Get, HttpCode, Param, Patch, Post, Put } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import type { BlockedUser, EmergencyContact, Me, OtpRequestResponse, SavedLocation, SessionSummary } from '@tripmate/types';
import {
  emailChangeBody,
  emailVerifyBody,
  emergencyContactBody,
  savedLocationBody,
  updateEmergencyContactBody,
  updateMeBody,
  updateSavedLocationBody,
  uuid,
  type EmergencyContactBody,
  type SavedLocationBody,
  type UpdateMeBody,
} from '@tripmate/validation';
import type { AuthUser, RequestContext } from '../../common/auth/auth.types.js';
import { CurrentUser, ReqContext } from '../../common/auth/decorators.js';
import { SessionService } from '../sessions/session.service.js';
import { StepUpService } from '../sessions/step-up.service.js';
import { BlocksService } from './blocks.service.js';
import { EmailService } from './email.service.js';
import { EmergencyContactsService } from './emergency-contacts.service.js';
import { MeService } from './me.service.js';
import { SavedLocationsService } from './saved-locations.service.js';

@ApiTags('me')
@ApiBearerAuth()
@Controller('me')
export class UsersController {
  constructor(
    private readonly me: MeService,
    private readonly sessions: SessionService,
    private readonly stepUp: StepUpService,
    private readonly places: SavedLocationsService,
    private readonly contacts: EmergencyContactsService,
    private readonly blocks: BlocksService,
    private readonly email: EmailService,
  ) {}

  // ── Profile & account
  @Get()
  get(@CurrentUser() user: AuthUser): Promise<Me> {
    return this.me.get(user.userId);
  }

  @Patch()
  update(@CurrentUser() user: AuthUser, @Body({ schema: updateMeBody }) body: UpdateMeBody): Promise<Me> {
    return this.me.update(user.userId, body);
  }

  /** Schedules account deletion (30-day grace). Requires a recent step-up. */
  @Delete()
  async remove(@CurrentUser() user: AuthUser, @ReqContext() ctx: RequestContext) {
    await this.stepUp.require(user.sessionId);
    const res = await this.me.requestDeletion(user.userId, ctx);
    await this.stepUp.consume(user.sessionId);
    return res;
  }

  // ── Device sessions
  @Get('sessions')
  listSessions(@CurrentUser() user: AuthUser): Promise<SessionSummary[]> {
    return this.sessions.list(user.userId, user.sessionId);
  }

  @Delete('sessions/:id')
  @HttpCode(204)
  async revokeSession(@CurrentUser() user: AuthUser, @Param('id', { schema: uuid }) id: string): Promise<void> {
    await this.sessions.revokeOwn(user.userId, id);
  }

  // ── Email (a recovery channel, so changing it needs step-up)
  @Post('email')
  @HttpCode(202)
  async requestEmail(
    @CurrentUser() user: AuthUser,
    @Body({ schema: emailChangeBody }) body: { email: string },
    @ReqContext() ctx: RequestContext,
  ): Promise<OtpRequestResponse> {
    await this.stepUp.require(user.sessionId);
    return this.email.requestChange(user.userId, body.email, ctx);
  }

  @Post('email/verify')
  verifyEmail(@CurrentUser() user: AuthUser, @Body({ schema: emailVerifyBody }) body: { code: string }, @ReqContext() ctx: RequestContext) {
    return this.email.confirm(user.userId, body.code, ctx);
  }

  // ── Saved places
  @Get('saved-locations')
  listPlaces(@CurrentUser() user: AuthUser): Promise<SavedLocation[]> {
    return this.places.list(user.userId);
  }

  @Post('saved-locations')
  createPlace(@CurrentUser() user: AuthUser, @Body({ schema: savedLocationBody }) body: SavedLocationBody): Promise<SavedLocation> {
    return this.places.create(user.userId, body);
  }

  @Patch('saved-locations/:id')
  updatePlace(
    @CurrentUser() user: AuthUser,
    @Param('id', { schema: uuid }) id: string,
    @Body({ schema: updateSavedLocationBody }) body: Partial<SavedLocationBody>,
  ): Promise<SavedLocation> {
    return this.places.update(user.userId, id, body);
  }

  @Delete('saved-locations/:id')
  @HttpCode(204)
  async removePlace(@CurrentUser() user: AuthUser, @Param('id', { schema: uuid }) id: string): Promise<void> {
    await this.places.remove(user.userId, id);
  }

  // ── Emergency contacts (receive SOS alerts with live location, so changes need step-up)
  @Get('emergency-contacts')
  listContacts(@CurrentUser() user: AuthUser): Promise<EmergencyContact[]> {
    return this.contacts.list(user.userId);
  }

  @Post('emergency-contacts')
  async createContact(
    @CurrentUser() user: AuthUser,
    @Body({ schema: emergencyContactBody }) body: EmergencyContactBody,
  ): Promise<EmergencyContact> {
    await this.stepUp.require(user.sessionId);
    return this.contacts.create(user.userId, body);
  }

  @Patch('emergency-contacts/:id')
  async updateContact(
    @CurrentUser() user: AuthUser,
    @Param('id', { schema: uuid }) id: string,
    @Body({ schema: updateEmergencyContactBody }) body: Partial<EmergencyContactBody>,
  ): Promise<EmergencyContact> {
    await this.stepUp.require(user.sessionId);
    return this.contacts.update(user.userId, id, body);
  }

  @Delete('emergency-contacts/:id')
  @HttpCode(204)
  async removeContact(@CurrentUser() user: AuthUser, @Param('id', { schema: uuid }) id: string): Promise<void> {
    await this.contacts.remove(user.userId, id);
  }

  // ── Blocks
  @Get('blocks')
  listBlocks(@CurrentUser() user: AuthUser): Promise<BlockedUser[]> {
    return this.blocks.list(user.userId);
  }

  @Put('blocks/:userId')
  @HttpCode(204)
  async block(@CurrentUser() user: AuthUser, @Param('userId', { schema: uuid }) target: string): Promise<void> {
    await this.blocks.block(user.userId, target);
  }

  @Delete('blocks/:userId')
  @HttpCode(204)
  async unblock(@CurrentUser() user: AuthUser, @Param('userId', { schema: uuid }) target: string): Promise<void> {
    await this.blocks.unblock(user.userId, target);
  }
}
