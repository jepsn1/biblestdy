import {
  Global,
  Inject,
  Injectable,
  Logger,
  Module,
  type OnModuleDestroy,
  type OnModuleInit,
} from '@nestjs/common';
import { PAPER_SUMMARIES } from '../notes/paper-summaries';
import {
  SCRIPTURE_PROVIDER,
  type ScriptureProvider,
} from '../scripture/provider';
import { ScriptureModule } from '../scripture/scripture.module';
import { claudeClient, ClaudeReader } from './claude-reader';
import { DrizzlePaperStore } from './drizzle.store';
import { FakeReader } from './fake-reader';
import { PaperFinisher, type TranslationOf } from './finisher';
import { paperLimits, type PaperLimits } from './limits';
import { PaperController, PaperUploadGuard } from './paper.controller';
import { PaperService } from './paper.service';
import type { PaperStore } from './paper.store';
import { PAPER_READER, selectReader, type PaperReader } from './reader';
import { noNotifier, SCAN_NOTIFIER, type ScanNotifier } from './scan-notifier';
import { PaperWorker } from './worker';

const PAPER_STORE = Symbol('PAPER_STORE');
const PAPER_LIMITS = Symbol('PAPER_LIMITS');
const log = new Logger('Paper');

/** From the provider's (cached) translation list; a failed list is an unknown
 * translation, not a failed note. */
const translationFrom =
  (provider: ScriptureProvider): TranslationOf =>
  async (id) => {
    try {
      const list = await provider.listTranslations();
      return list.find((t) => t.id === id) ?? null;
    } catch {
      return null;
    }
  };

/** The worker runs as long as the API does. */
@Injectable()
class PaperWorkerLife implements OnModuleInit, OnModuleDestroy {
  constructor(@Inject(PaperWorker) private readonly worker: PaperWorker) {}

  onModuleInit(): void {
    this.worker.start();
  }

  onModuleDestroy(): Promise<void> {
    return this.worker.stop();
  }
}

/** Paper notes: photos of handwritten pages, read into notes. Global, because
 * every note says what paper it has (PAPER_SUMMARIES). */
@Global()
@Module({
  imports: [ScriptureModule],
  controllers: [PaperController],
  providers: [
    PaperUploadGuard,
    PaperWorkerLife,
    { provide: PAPER_STORE, useFactory: () => new DrizzlePaperStore() },
    { provide: PAPER_SUMMARIES, useExisting: PAPER_STORE },
    { provide: PAPER_LIMITS, useFactory: () => paperLimits(process.env) },
    {
      provide: PAPER_READER,
      useFactory: () =>
        selectReader(
          process.env,
          {
            claude: (key) => new ClaudeReader(claudeClient(key), log),
            fake: (fixture) => new FakeReader(fixture),
          },
          log,
        ),
    },
    { provide: SCAN_NOTIFIER, useValue: noNotifier },
    {
      provide: PaperFinisher,
      inject: [PAPER_STORE, SCRIPTURE_PROVIDER],
      useFactory: (store: PaperStore, provider: ScriptureProvider) =>
        new PaperFinisher(store, translationFrom(provider), Date.now, log),
    },
    {
      provide: PaperWorker,
      inject: [PAPER_STORE, PAPER_READER, PaperFinisher, PAPER_LIMITS],
      useFactory: (
        store: PaperStore,
        reader: PaperReader | null,
        finisher: PaperFinisher,
        limits: PaperLimits,
      ) => new PaperWorker({ store, reader, finisher, limits, log }),
    },
    {
      provide: PaperService,
      inject: [
        PAPER_STORE,
        PAPER_READER,
        PaperWorker,
        PaperFinisher,
        PAPER_LIMITS,
        SCAN_NOTIFIER,
      ],
      useFactory: (
        store: PaperStore,
        reader: PaperReader | null,
        worker: PaperWorker,
        finisher: PaperFinisher,
        limits: PaperLimits,
        notifier: ScanNotifier,
      ) =>
        new PaperService({
          store,
          reader,
          worker,
          finisher,
          limits,
          notifier,
          log,
        }),
    },
  ],
  exports: [PAPER_SUMMARIES],
})
export class PaperModule {}
