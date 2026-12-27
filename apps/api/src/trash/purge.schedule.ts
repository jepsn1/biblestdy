import {
  Injectable,
  Logger,
  type OnModuleDestroy,
  type OnModuleInit,
} from '@nestjs/common';
import { describeError } from '../http/describe-error';
import { DrizzlePaperStore } from '../paper/drizzle.store';
import { DrizzlePushStore } from '../push/push.store';
import { purgeDeleted, purgePaper } from './purge';

const EVERY_MS = 15 * 60_000;

/** Purges expired soft-deleted rows (#64), abandoned paper readings and phones
 * whose sign-in ended, at startup and every 15 min. */
@Injectable()
export class TrashPurgeSchedule implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger('Trash');
  private timer?: NodeJS.Timeout;

  onModuleInit(): void {
    void this.run();
    this.timer = setInterval(() => void this.run(), EVERY_MS);
    this.timer.unref();
  }

  onModuleDestroy(): void {
    clearInterval(this.timer);
  }

  private async run(): Promise<void> {
    try {
      await purgeDeleted();
    } catch (err) {
      this.logger.error(`trash purge failed: ${describeError(err)}`);
    }
    try {
      await purgePaper(new DrizzlePaperStore());
    } catch (err) {
      this.logger.error(`paper purge failed: ${describeError(err)}`);
    }
    try {
      await new DrizzlePushStore().purge(new Date());
    } catch (err) {
      this.logger.error(`push purge failed: ${describeError(err)}`);
    }
  }
}
