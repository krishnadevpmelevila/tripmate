import { Injectable, type ExecutionContext } from '@nestjs/common';
import { ThrottlerGuard } from '@nestjs/throttler';

/** Rate-limits HTTP requests only; WebSocket traffic is bounded by the gateway and per-route limits. */
@Injectable()
export class HttpThrottlerGuard extends ThrottlerGuard {
  override async canActivate(ctx: ExecutionContext): Promise<boolean> {
    return ctx.getType() === 'http' ? super.canActivate(ctx) : true;
  }
}
