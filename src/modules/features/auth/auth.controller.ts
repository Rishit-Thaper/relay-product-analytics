import { Body, Controller, HttpCode, Post } from '@nestjs/common';
import { response } from '../../../shared/dto/response';
import { AuthService } from './auth.service';
import { CredentialsDto, SessionResponseDto } from './dto/credentials.dto';

@Controller('v1/auth')
export class AuthController {
  constructor(private readonly auth: AuthService) {}

  @Post('register')
  async register(@Body() body: CredentialsDto) {
    return response(SessionResponseDto, await this.auth.register(body));
  }

  @Post('sign-in')
  @HttpCode(200)
  async signIn(@Body() body: CredentialsDto) {
    return response(SessionResponseDto, await this.auth.signIn(body));
  }
}
