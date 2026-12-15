import { CanActivate, ExecutionContext, Injectable, createParamDecorator } from '@nestjs/common';
import { AuthService } from '../auth.service';

type SessionRequest = { headers: { authorization?: string }; accountId: string };

@Injectable()
export class SessionGuard implements CanActivate {
  constructor(private readonly auth: AuthService) {}

  async canActivate(context: ExecutionContext) {
    const request = context.switchToHttp().getRequest<SessionRequest>();
    request.accountId = await this.auth.accountId(request.headers.authorization);
    return true;
  }
}

export const CurrentAccountId = createParamDecorator((_, context: ExecutionContext) =>
  context.switchToHttp().getRequest<SessionRequest>().accountId);
