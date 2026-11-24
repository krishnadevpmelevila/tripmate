import { Injectable, UnauthorizedException, type CanActivate, type ExecutionContext } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { SessionService } from '../../modules/sessions/session.service.js';
import { TokenService } from '../../modules/sessions/token.service.js';
import type { AuthedRequest } from './auth.types.js';
import { IS_PUBLIC } from './decorators.js';

/** Global guard: every route requires a valid access token unless marked @Public(). */
@Injectable()
export class JwtAuthGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly tokens: TokenService,
    private readonly sessions: SessionService,
  ) {}

  async canActivate(ctx: ExecutionContext): Promise<boolean> {
    // WebSocket clients authenticate once at connection (see RealtimeGateway).
    if (ctx.getType() !== 'http') return true;
    if (this.reflector.getAllAndOverride<boolean>(IS_PUBLIC, [ctx.getHandler(), ctx.getClass()])) return true;
    const req = ctx.switchToHttp().getRequest<AuthedRequest>();
    const header = req.headers.authorization;
    if (!header?.startsWith('Bearer ')) {
      throw new UnauthorizedException({ code: 'UNAUTHENTICATED', message: 'Sign in to continue' });
    }
    const claims = await this.tokens.verify(header.slice(7).trim());
    if (!(await this.sessions.isActive(claims.sessionId))) {
      throw new UnauthorizedException({ code: 'SESSION_REVOKED', message: 'You were signed out. Sign in again.' });
    }
    req.user = { userId: claims.userId, sessionId: claims.sessionId };
    return true;
  }
}
