import { Body, Controller, Get, Param, Post, Query } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import type { ChatMessage } from '@tripmate/types';
import { sendMessageBody, uuid, type SendMessageBody } from '@tripmate/validation';
import type { AuthUser } from '../../common/auth/auth.types.js';
import { CurrentUser } from '../../common/auth/decorators.js';
import { ChatService } from './chat.service.js';

@ApiTags('chat')
@ApiBearerAuth()
@Controller('conversations')
export class ChatController {
  constructor(private readonly chat: ChatService) {}

  @Get(':id/messages')
  list(@CurrentUser() user: AuthUser, @Param('id', { schema: uuid }) id: string, @Query('before') before?: string): Promise<ChatMessage[]> {
    const cursor = typeof before === 'string' && !Number.isNaN(Date.parse(before)) ? before : undefined;
    return this.chat.list(user.userId, id, cursor);
  }

  @Post(':id/messages')
  @Throttle({ default: { limit: 30, ttl: 60_000 } })
  send(@CurrentUser() user: AuthUser, @Param('id', { schema: uuid }) id: string, @Body({ schema: sendMessageBody }) body: SendMessageBody): Promise<ChatMessage> {
    return this.chat.send(user.userId, id, body);
  }
}
