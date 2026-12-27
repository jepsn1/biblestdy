export { healthStatus, type HealthStatus } from './health.js'
export {
  BOOKS,
  findBook,
  getBook,
  bookIndex,
  chapterCount,
  bookName,
  suggestBooks,
  type Book,
  type BookId,
  type BookSuggestion,
} from './books.js'
export { DANISH_BOOKS, ONE_PSALM, type BookLocale } from './book-names.js'
export { parseReference, formatReference, compareReferences, type Reference } from './reference.js'
export type { Translation, Verse, Section, Chapter, TextBlock } from './scripture.js'
export {
  words,
  buildAnchor,
  wordRangeInVerse,
  sameAnchor,
  payloadAnchor,
  anchorReference,
  HIGHLIGHT_COLORS,
  DEFAULT_HIGHLIGHT_COLOR,
  isHighlightColor,
  type Anchor,
  type WordPos,
  type Highlight,
  type NewHighlight,
  type HighlightColor,
  type Annotation,
  type AnnotationMark,
  type NewAnnotation,
  type Note,
  type NoteAnchor,
  type NoteRef,
  type NoteRefMark,
  type NoteRefOrigin,
  type NewNote,
  type NoteConflict,
} from './anchor.js'
export { aboutChapterOf, sameAbout, type NoteAbout } from './note-about.js'
export {
  PAPER_MAX_PAGES,
  PAPER_MAX_BYTES,
  PAPER_MAX_EDGE,
  PAPER_THUMB_EDGE,
  PAPER_THUMB_MAX_BYTES,
  PAPER_MAX_TILES,
  PAPER_TILE,
  paperSizeFits,
  type PaperStatus,
  type PaperErrorCode,
  type PaperRefusalReason,
  type PaperRefusal,
  type PaperTarget,
  type PaperReadingStatus,
  type PaperPageState,
  type PaperPage,
  type PaperResult,
  type PaperReading,
  type NewPaperReading,
  SCAN_REQUEST_MS,
  type NewScanRequest,
  type ScanRequest,
  type PhoneScanState,
  type PaperPhoto,
  type NotePaperSummary,
  type PaperCheckKind,
  type PaperCheck,
  type PaperLeftOut,
  type PaperDetails,
} from './paper.js'
// Types only: the functions need the versification data, so they live at
// '@biblestdy/shared/reference-finder' and '@biblestdy/shared/note-place'.
export type { FoundReference, FindOptions, NamedBook } from './reference-finder.js'
export type { PlacedNote, ReadingChapter, NoteSection } from './note-place.js'
export type { ChapterConnections } from './connections.js'
export type { Tag } from './tags.js'
export {
  READER_STYLES,
  isReaderStyle,
  type ReaderStyle,
  TEXT_SIZES,
  DEFAULT_TEXT_SIZE,
  isTextSize,
  type TextSize,
  type Preferences,
  type PreferencesPatch,
  type HighlightLabels,
  HIGHLIGHT_LABEL_MAX,
  parseHighlightLabels,
} from './preferences.js'
export { TRANSLATION_INFO, translationInfo, type TranslationInfo } from './translation-info.js'
export {
  SCRIPTURE_HREF_PREFIX,
  parseScriptureHref,
  formatScriptureHref,
  toScriptureRef,
  sameScriptureRef,
  scriptureLinks,
  refsInMarkdown,
  scriptureLinkMarkdown,
  WRITTEN_TITLE,
  isWrittenTitle,
  isShownTitle,
  shownTitle,
  parseMarkTitle,
  formatMarkTitle,
  refEndChapter,
  refTouchesChapter,
  type ScriptureRef,
  type ScriptureLink,
  type CitedRef,
  type MarkLink,
  type MarkLinkKind,
} from './scripture-href.js'
export {
  targetVerses,
  resolveInChapter,
  type VerseRange,
  type VerseUnit,
  type ChapterVerses,
  type ResolvedRange,
  type Resolution,
} from './scripture-resolve.js'
// Versification (#166): types only here. The functions + data live at
// '@biblestdy/shared/versification' so they stay out of the first-load bundle.
export type {
  Scheme,
  SliceKind,
  MappedSlice,
  Numbering,
  NumberingLike,
  Override,
  TargetUnits,
  SourceAnchor,
  UnionTarget,
} from './versification.js'
export { TRASH_DAYS, TRASH_MS, daysLeft, type Deleted, type TrashList } from './trash.js'
