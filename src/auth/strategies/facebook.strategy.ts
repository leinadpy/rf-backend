import { Injectable } from '@nestjs/common';
import { PassportStrategy } from '@nestjs/passport';
import { Strategy, Profile } from 'passport-facebook';
import { ConfigService } from '@nestjs/config';
import { AuthService } from '../auth.service';

@Injectable()
export class FacebookStrategy extends PassportStrategy(Strategy, 'facebook') {
  constructor(
    private configService: ConfigService,
    private authService: AuthService,
  ) {
    super({
      clientID:
        configService.get<string>('FACEBOOK_APP_ID') || 'default-app-id',
      clientSecret:
        configService.get<string>('FACEBOOK_APP_SECRET') || 'default-secret',
      callbackURL: '/auth/facebook/callback',
      profileFields: ['id', 'emails', 'name', 'picture'],
    });
  }

  async validate(
    accessToken: string,
    refreshToken: string,
    profile: Profile,
  ): Promise<any> {
    const { id, name, emails, photos } = profile;
    const user = await this.authService.validateOAuthUser({
      provider: 'facebook',
      providerId: id,
      email: emails?.[0]?.value || `${id}@facebook.com`,
      firstName: name?.givenName || 'Usuario',
      lastName: name?.familyName || 'Facebook',
      profilePicture: photos?.[0]?.value,
    });
    return user;
  }
}
