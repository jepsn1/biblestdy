import { Controller, Get, Header, NotFoundException } from '@nestjs/common';
import { signInConfig } from './auth';
import {
  androidCerts,
  publicOptions,
  type SignInOptions,
} from './sign-in-config';

/** Public: what the sign-in page may offer, and the two files that tie the
 * phone apps to the domain (Caddy puts them under /.well-known, docs/login.md). */
@Controller()
export class SignInController {
  @Get('sign-in-options')
  @Header('Cache-Control', 'no-cache')
  options(): SignInOptions {
    return publicOptions(signInConfig);
  }

  @Get('app-links/apple')
  apple() {
    const team = process.env.APPLE_TEAM_ID?.trim();
    if (!team) throw new NotFoundException();
    const bundle = process.env.APPLE_BUNDLE_ID?.trim() || 'com.biblestdy.app';
    return { webcredentials: { apps: [`${team}.${bundle}`] } };
  }

  @Get('app-links/android')
  android() {
    const certs = androidCerts(process.env);
    if (!certs.length) throw new NotFoundException();
    return [
      {
        relation: ['delegate_permission/common.get_login_creds'],
        target: {
          namespace: 'android_app',
          package_name: 'com.biblestdy.app',
          sha256_cert_fingerprints: certs,
        },
      },
    ];
  }
}
