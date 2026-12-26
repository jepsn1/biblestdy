import { Module } from '@nestjs/common';
import { AnnotationsController } from './annotations.controller';
import { abbrFromProvider } from '../notes/chapter-scope';
import {
  SCRIPTURE_PROVIDER,
  type ScriptureProvider,
} from '../scripture/provider';
import { ScriptureModule } from '../scripture/scripture.module';
import { AnnotationsService } from './annotations.service';

@Module({
  imports: [ScriptureModule],
  controllers: [AnnotationsController],
  providers: [
    {
      provide: AnnotationsService,
      inject: [SCRIPTURE_PROVIDER],
      useFactory: (provider: ScriptureProvider) =>
        new AnnotationsService(abbrFromProvider(provider)),
    },
  ],
  exports: [AnnotationsService],
})
export class AnnotationsModule {}
