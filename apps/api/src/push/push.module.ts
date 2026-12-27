import { Module } from '@nestjs/common';
import { SCAN_NOTIFIER } from '../paper/scan-notifier';
import { apnsConfigFrom, ApnsSender } from './apns.sender';
import { PushController } from './push.controller';
import { PushService } from './push.service';
import { DrizzlePushStore } from './push.store';

/** Notifications on the user's phones (docs/MOBILE.md, "Notifications"). */
@Module({
  controllers: [PushController],
  providers: [
    {
      provide: PushService,
      useFactory: () => {
        const config = apnsConfigFrom(process.env);
        return new PushService(
          new DrizzlePushStore(),
          config && new ApnsSender(config),
        );
      },
    },
    { provide: SCAN_NOTIFIER, useExisting: PushService },
  ],
  exports: [SCAN_NOTIFIER],
})
export class PushModule {}
