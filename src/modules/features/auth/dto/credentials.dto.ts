import { Expose, Transform } from 'class-transformer';
import { IsEmail, IsString, Length, MaxLength } from 'class-validator';

export class CredentialsDto {
  @Transform(({ value }) => typeof value === 'string' ? value.trim().toLowerCase() : value)
  @IsEmail()
  @MaxLength(254)
  email!: string;

  @IsString()
  @Length(12, 128)
  password!: string;
}

export class SessionResponseDto {
  @Expose() accountId!: string;
  @Expose() sessionToken!: string;
  @Expose() accessToken!: string;
  @Expose() refreshToken!: string;
  @Expose() expiresIn!: number;
  @Expose() refreshExpiresIn!: number;
}
