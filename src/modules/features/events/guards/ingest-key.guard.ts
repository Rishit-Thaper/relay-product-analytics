import { CanActivate, ExecutionContext, Injectable, createParamDecorator } from '@nestjs/common';
import { bearerHash } from '../../../../shared/auth/tokens';

type IngestRequest = { headers: { authorization?: string }; ingestKeyHash: string };

@Injectable()
export class IngestKeyGuard implements CanActivate {
  canActivate(context: ExecutionContext) {
    const request = context.switchToHttp().getRequest<IngestRequest>();
    request.ingestKeyHash = bearerHash(request.headers.authorization, 'ing');
    return true;
  }
}

export const IngestKeyHash = createParamDecorator((_, context: ExecutionContext) =>
  context.switchToHttp().getRequest<IngestRequest>().ingestKeyHash);
