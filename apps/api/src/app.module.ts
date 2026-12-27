import { Module } from '@nestjs/common';
import { APP_FILTER } from '@nestjs/core';
import { AppController } from './app.controller';
import { AccountModule } from './account/account.module';
import { AnnotationsModule } from './annotations/annotations.module';
import { SignInController } from './auth/sign-in.controller';
import { ConnectionsModule } from './connections/connections.module';
import { FumsModule } from './fums/fums.module';
import { HighlightsModule } from './highlights/highlights.module';
import { QuietErrorsFilter } from './http/quiet-errors.filter';
import { NotesModule } from './notes/notes.module';
import { PaperModule } from './paper/paper.module';
import { PreferencesModule } from './preferences/preferences.module';
import { PushModule } from './push/push.module';
import { ScriptureModule } from './scripture/scripture.module';
import { TagsModule } from './tags/tags.module';
import { TrashModule } from './trash/trash.module';

@Module({
  imports: [
    AccountModule,
    ScriptureModule,
    FumsModule,
    HighlightsModule,
    AnnotationsModule,
    NotesModule,
    PaperModule,
    PushModule,
    ConnectionsModule,
    TagsModule,
    PreferencesModule,
    TrashModule,
  ],
  controllers: [AppController, SignInController],
  providers: [{ provide: APP_FILTER, useClass: QuietErrorsFilter }],
})
export class AppModule {}
