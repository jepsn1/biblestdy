import { Module } from '@nestjs/common';
import { DrizzleNoteStore } from '../notes/notes.store';
import { DrizzlePaperStore } from '../paper/drizzle.store';
import { DrizzlePushStore } from '../push/push.store';
import { DrizzleTagStore } from '../tags/tags.store';
import { AccountController } from './account.controller';
import { AccountService } from './account.service';
import { DrizzleAccountStore } from './account.store';
import { cutAppleTie } from './apple-tie';

@Module({
  controllers: [AccountController],
  providers: [
    {
      provide: AccountService,
      useFactory: () =>
        new AccountService(
          new DrizzleAccountStore(),
          new DrizzleNoteStore(),
          new DrizzleTagStore(),
          new DrizzlePaperStore(),
          new DrizzlePushStore(),
          cutAppleTie,
        ),
    },
  ],
})
export class AccountModule {}
