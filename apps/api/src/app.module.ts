import { Module } from '@nestjs/common';
import { AppController } from './app.controller';
import { AccountModule } from './account/account.module';
import { AnnotationsModule } from './annotations/annotations.module';
import { ConnectionsModule } from './connections/connections.module';
import { FumsModule } from './fums/fums.module';
import { HighlightsModule } from './highlights/highlights.module';
import { NotesModule } from './notes/notes.module';
import { PaperModule } from './paper/paper.module';
import { PreferencesModule } from './preferences/preferences.module';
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
    ConnectionsModule,
    TagsModule,
    PreferencesModule,
    TrashModule,
  ],
  controllers: [AppController],
})
export class AppModule {}
