export type ExamId =
  | 'jee_main'
  | 'jee_advanced'
  | 'neet_ug'
  | 'cbse_12'
  | 'cbse_10'
  | 'cuet_ug';

export type StudentClass = 'class_10' | 'class_11' | 'class_12' | 'dropper';
export type PracticeMode = 'timed' | 'endless' | 'targeted' | 'chapter';
export type QuestionFormatPreference = 'mcq' | 'numerical' | 'mixed';
export type QuestionType = 'mcq' | 'numerical';
export type SourceMix = 'all' | 'pyq' | 'generated';
export type SourceType = 'pyq' | 'generated';
export type DifficultyLevel = 'foundation' | 'exam' | 'challenge';
export type MasteryStatus = 'weak' | 'improving' | 'strong';
export type AttemptResult = 'correct' | 'incorrect' | 'skipped';
export type SessionStatus = 'in_progress' | 'completed';
export type BookmarkReason = 'manual' | 'wrong_answer';

export interface SubjectSyllabus {
  id: string;
  name: string;
  chapters: {
    name: string;
    topics: string[];
  }[];
}

export interface ExamSpec {
  id: ExamId;
  name: string;
  shortName: string;
  conductingBody: string;
  portalName: string;
  portalUrl: string;
  pyqPortalUrl: string;
  markingSummary: string;
  correctMarks: number;
  incorrectMarks: number;
  numericalIncorrectMarks: number;
  supportsNumerical: boolean;
  defaultDurationMinutes: number;
  subjects: SubjectSyllabus[];
}

export interface CitationSource {
  title: string;
  url: string;
  domain: string;
  isOfficial: boolean;
}

export interface QuestionDiagram {
  svg: string;
  caption?: string;
  kind?: 'graph' | 'physics' | 'optics' | 'circuit' | 'geometry' | 'chemistry' | 'biology';
}

export interface GeneratedQuestion {
  id: string;
  exam: ExamId;
  subject: string;
  chapter: string;
  topic: string;
  questionType: QuestionType;
  sourceType: SourceType;
  sourceLabel: string;
  difficulty: DifficultyLevel;
  prompt: string;
  diagram?: QuestionDiagram;
  options: string[];
  correctAnswer: string;
  tolerance?: number;
  unit?: string;
  hint: string;
  explanation: string;
  citationUrl: string;
  citationTitle?: string;
}

export interface UserProfile {
  uid: string;
  displayName: string;
  email: string;
  targetExams: ExamId[];
  activeExam: ExamId;
  studentClass: StudentClass;
  dailyGoal: number;
  currentStreak: number;
  longestStreak: number;
  totalAttempted: number;
  totalCorrect: number;
  todayCount: number;
  lastActiveDate: string;
  onboardingComplete: boolean;
  avatarDataUrl?: string;
  targetExamDates?: Partial<Record<ExamId, string>>;
  username?: string;
  bio?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface TopicStat {
  id: string;
  userId: string;
  exam: ExamId;
  subject: string;
  chapter: string;
  topic: string;
  attempts: number;
  correct: number;
  incorrect: number;
  skipped: number;
  totalTimeMs: number;
  masteryScore: number;
  status: MasteryStatus;
  lastPracticedAt?: { toDate?: () => Date; seconds?: number };
}

export interface PracticeSession {
  id: string;
  userId: string;
  exam: ExamId;
  mode: PracticeMode;
  questionType: QuestionFormatPreference;
  sourceMix: SourceMix;
  difficulty: DifficultyLevel;
  subject: string;
  chapter: string;
  targetCount: number;
  durationSeconds: number;
  answeredCount: number;
  correctCount: number;
  incorrectCount: number;
  skippedCount: number;
  score: number;
  maxScore: number;
  status: SessionStatus;
  createdAt?: { toDate?: () => Date; seconds?: number };
  updatedAt?: { toDate?: () => Date; seconds?: number };
}

export interface AttemptRecord {
  id: string;
  userId: string;
  sessionId: string;
  exam: ExamId;
  subject: string;
  chapter: string;
  topic: string;
  questionType: QuestionType;
  sourceType: SourceType;
  sourceLabel: string;
  difficulty: DifficultyLevel;
  prompt: string;
  options: string[];
  correctAnswer: string;
  studentAnswer: string;
  result: AttemptResult;
  marksDelta: number;
  timeSpentMs: number;
  explanation: string;
  citationUrl: string;
  createdAt?: { toDate?: () => Date; seconds?: number };
}

export interface BookmarkEntry {
  id: string;
  userId: string;
  exam: ExamId;
  subject: string;
  chapter: string;
  topic: string;
  questionType: QuestionType;
  sourceType: SourceType;
  sourceLabel: string;
  difficulty: DifficultyLevel;
  prompt: string;
  options: string[];
  correctAnswer: string;
  explanation: string;
  citationUrl: string;
  reason: BookmarkReason;
  note: string;
  createdAt?: { toDate?: () => Date; seconds?: number };
  updatedAt?: { toDate?: () => Date; seconds?: number };
}

export interface PracticeConfig {
  exam: ExamId;
  mode: PracticeMode;
  questionType: QuestionFormatPreference;
  sourceMix: SourceMix;
  difficulty: DifficultyLevel;
  subject: string;
  chapter: string;
  topic: string;
  subjects?: string[];
  chapters?: string[];
  topics?: string[];
  targetCount: number;
  durationMinutes: number;
  focusTopics?: { subject: string; chapter: string; topic: string }[];
  seedQuery?: string;
  presetQuestions?: GeneratedQuestion[];
  isMistakeRetry?: boolean;
  isOfflinePack?: boolean;
  resumeSession?: boolean;
  challengeId?: string;
}

export interface PyqSearchResult {
  summary: string;
  exam: ExamId;
  subject: string;
  year: string;
  sources: CitationSource[];
  suggestedChapters: { subject: string; chapter: string; topic: string; reason: string }[];
}

export type DepartmentId = 'jee' | 'neet' | 'cbse_12' | 'cbse_10' | 'cuet';
export type CommunityCategory = 'doubt' | 'strategy' | 'resource' | 'discussion';
export type CommunityMediaType = 'none' | 'image' | 'audio';

export interface DepartmentSpec {
  id: DepartmentId;
  name: string;
  shortName: string;
  description: string;
  exams: ExamId[];
  subjects: string[];
}

export interface CommunityPost {
  id: string;
  department: DepartmentId;
  authorUid: string;
  authorName: string;
  authorClass: StudentClass;
  category: CommunityCategory;
  subject: string;
  body: string;
  mediaId: string;
  mediaType: CommunityMediaType;
  mediaMime: string;
  mediaName: string;
  replyCount: number;
  upvoteCount?: number;
  upvoterUids?: string[];
  bestReplyId?: string;
  createdAt?: { toDate?: () => Date; seconds?: number };
  updatedAt?: { toDate?: () => Date; seconds?: number };
}

export interface CommunityReply {
  id: string;
  postId: string;
  department: DepartmentId;
  authorUid: string;
  authorName: string;
  authorClass: StudentClass;
  body: string;
  mediaId: string;
  mediaType: CommunityMediaType;
  mediaMime: string;
  mediaName: string;
  upvoteCount?: number;
  upvoterUids?: string[];
  isBestSolution?: boolean;
  createdAt?: { toDate?: () => Date; seconds?: number };
}

export interface CommunityMedia {
  id: string;
  department: DepartmentId;
  authorUid: string;
  mediaType: 'image' | 'audio';
  mimeType: string;
  fileName: string;
  dataUrl: string;
  sizeBytes: number;
}

export type LeaderboardScope = 'department' | 'global';
export type LeaderboardSort = 'xp' | 'streak' | 'accuracy' | 'solved';

export interface LeaderboardEntry {
  uid: string;
  displayName: string;
  department: DepartmentId;
  studentClass: StudentClass;
  totalAttempted: number;
  totalCorrect: number;
  accuracy: number;
  currentStreak: number;
  longestStreak: number;
  xp: number;
  weekKey?: string;
  weeklyAttempted?: number;
  weeklyCorrect?: number;
  weeklyXp?: number;
  lastActiveDate: string;
  updatedAt?: { toDate?: () => Date; seconds?: number };
}

export type ThemeId =
  | 'light'
  | 'dark'
  | 'sepia'
  | 'midnight'
  | 'forest'
  | 'ocean'
  | 'lavender'
  | 'carbon';
export type FeedbackCategory = 'bug' | 'feature' | 'question_error' | 'feedback' | 'other';
export type FeedbackStatus = 'open' | 'reviewed' | 'resolved';

export interface FeedbackReport {
  id: string;
  authorUid: string;
  authorName: string;
  category: FeedbackCategory;
  exam: ExamId;
  subject: string;
  message: string;
  status: FeedbackStatus;
  adminReply?: string;
  createdAt?: { toDate?: () => Date; seconds?: number };
}

export type CommunityReportReason = 'spam' | 'incorrect' | 'abusive' | 'other';

export interface CommunityReport {
  id: string;
  reporterUid: string;
  reporterName: string;
  targetType: 'post' | 'reply';
  postId: string;
  replyId: string;
  department: DepartmentId;
  reason: CommunityReportReason;
  note: string;
  excerpt: string;
  createdAt?: { toDate?: () => Date; seconds?: number };
}

export interface CommunityDraft {
  department: DepartmentId;
  category: CommunityCategory;
  subject: string;
  body: string;
}

// ---- Social Community Space (Friends, Unique Handles, Inbox, Challenges) ----
export type FriendRequestStatus = 'pending' | 'accepted' | 'declined';
export type ChatMessageKind = 'text' | 'challenge' | 'target_update';
export type StudyChallengeStatus = 'pending' | 'active' | 'completed' | 'declined';

export interface PublicProfile {
  uid: string;
  username: string;
  displayName: string;
  displayNameLower: string;
  studentClass: StudentClass;
  activeExam: ExamId;
  targetExams: ExamId[];
  dailyGoal: number;
  currentStreak: number;
  avatarDataUrl?: string;
  bio?: string;
  updatedAt?: { toDate?: () => Date; seconds?: number };
}

export interface FriendRequest {
  requestId: string;
  fromUid: string;
  toUid: string;
  fromName: string;
  fromUsername: string;
  fromAvatar?: string;
  fromExam: ExamId;
  toName: string;
  toUsername: string;
  toAvatar?: string;
  toExam: ExamId;
  status: FriendRequestStatus;
  participants: string[];
  createdAt?: { toDate?: () => Date; seconds?: number };
  updatedAt?: { toDate?: () => Date; seconds?: number };
}

export interface SharedTargetPayload {
  exam: ExamId;
  label: string;
  date: string;
  dailyGoal: number;
}

export interface Conversation {
  convId: string;
  participants: string[];
  userAUid: string;
  userAName: string;
  userAUsername: string;
  userAAvatar?: string;
  userAExam: ExamId;
  userBUid: string;
  userBName: string;
  userBUsername: string;
  userBAvatar?: string;
  userBExam: ExamId;
  lastMessageText: string;
  lastMessageAt?: { toDate?: () => Date; seconds?: number };
  lastSenderUid: string;
  unreadForUid: string;
  sharedTargetExam?: ExamId | '';
  sharedTargetLabel?: string;
  sharedTargetDate?: string;
  sharedTargetDailyGoal?: number;
  sharedTargetUpdatedBy?: string;
  createdAt?: { toDate?: () => Date; seconds?: number };
  updatedAt?: { toDate?: () => Date; seconds?: number };
}

export interface ChatMessage {
  messageId: string;
  convId: string;
  senderUid: string;
  kind: ChatMessageKind;
  text: string;
  challengeId?: string;
  metaExam?: ExamId;
  metaSubject?: string;
  metaLabel?: string;
  metaDate?: string;
  metaDailyGoal?: number;
  metaCount?: number;
  metaDifficulty?: DifficultyLevel;
  createdAt?: { toDate?: () => Date; seconds?: number };
}

export interface StudyChallenge {
  challengeId: string;
  convId: string;
  participants: string[];
  creatorUid: string;
  creatorName: string;
  creatorUsername: string;
  opponentUid: string;
  opponentName: string;
  opponentUsername: string;
  exam: ExamId;
  subject: string;
  difficulty: DifficultyLevel;
  questionCount: number;
  status: StudyChallengeStatus;
  creatorScore: number;
  creatorCorrect: number;
  creatorDone: boolean;
  opponentScore: number;
  opponentCorrect: number;
  opponentDone: boolean;
  createdAt?: { toDate?: () => Date; seconds?: number };
  updatedAt?: { toDate?: () => Date; seconds?: number };
}

