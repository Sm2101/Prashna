import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Award,
  CheckCircle2,
  FileAudio,
  Flag,
  ImagePlus,
  Loader2,
  MessageSquare,
  Mic,
  Search,
  Send,
  Square,
  ThumbsUp,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import { DEPARTMENT_CATALOG, getDepartmentForExam, STUDENT_CLASSES } from '../data/examCatalog';
import { isAdminUser } from '../lib/admin';
import {
  compressImageFile,
  createCommunityPost,
  createCommunityReply,
  createCommunityReport,
  deleteCommunityPost,
  deleteCommunityReply,
  fetchCommunityMedia,
  fetchPostReplies,
  markBestSolution,
  prepareAudioBlob,
  subscribeDepartmentPosts,
  togglePostUpvote,
  toggleReplyUpvote,
  type PreparedMedia,
} from '../lib/communityDb';
import { MathText } from './MathText';
import type {
  CommunityCategory,
  CommunityDraft,
  CommunityPost,
  CommunityReply,
  CommunityReportReason,
  DepartmentId,
  StudentClass,
  UserProfile,
} from '../types/exam';

interface CommunityViewProps {
  profile: UserProfile;
  initialDraft?: CommunityDraft | null;
  onDraftConsumed?: () => void;
}

const CATEGORIES: { id: CommunityCategory; label: string }[] = [
  { id: 'doubt', label: 'Doubt' },
  { id: 'strategy', label: 'Strategy' },
  { id: 'resource', label: 'Resource' },
  { id: 'discussion', label: 'Discussion' },
];

const REPORT_REASONS: { id: CommunityReportReason; label: string }[] = [
  { id: 'spam', label: 'Spam or unrelated promotion' },
  { id: 'incorrect', label: 'Misleading / incorrect solution' },
  { id: 'abusive', label: 'Rude or inappropriate content' },
  { id: 'other', label: 'Other issue' },
];

interface ReportTarget {
  targetType: 'post' | 'reply';
  postId: string;
  replyId?: string;
  department: DepartmentId;
  excerpt: string;
}

function getClassLabel(cls: StudentClass): string {
  return STUDENT_CLASSES.find((c) => c.id === cls)?.label ?? cls;
}

function formatRelativeTime(ts?: { toDate?: () => Date; seconds?: number }): string {
  let ms = Date.now();
  if (ts?.toDate) {
    ms = ts.toDate().getTime();
  } else if (typeof ts?.seconds === 'number') {
    ms = ts.seconds * 1000;
  }
  const diffSec = Math.max(0, Math.floor((Date.now() - ms) / 1000));
  if (diffSec < 60) return 'just now';
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  const diffDay = Math.floor(diffHr / 24);
  if (diffDay < 7) return `${diffDay}d ago`;
  return new Date(ms).toLocaleDateString();
}

function MediaAttachment({
  mediaId,
  mediaType,
  mediaName,
  onOpenImage,
}: {
  mediaId: string;
  mediaType: 'image' | 'audio' | 'none';
  mediaName: string;
  onOpenImage: (url: string, alt: string) => void;
}) {
  const [dataUrl, setDataUrl] = useState<string>('');
  const [loading, setLoading] = useState(false);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (!mediaId || mediaType === 'none') return;
    let cancelled = false;
    setLoading(true);
    setFailed(false);
    fetchCommunityMedia(mediaId)
      .then((m) => {
        if (cancelled) return;
        if (m?.dataUrl) setDataUrl(m.dataUrl);
        else setFailed(true);
      })
      .catch(() => {
        if (!cancelled) setFailed(true);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [mediaId, mediaType]);

  if (!mediaId || mediaType === 'none') return null;

  if (loading) {
    return (
      <div className="h-28 w-full max-w-sm rounded-lg bg-slate-100 border border-slate-200 skeleton-pulse" />
    );
  }

  if (failed || !dataUrl) {
    return (
      <p className="text-xs text-slate-500 italic">
        Attachment could not be loaded ({mediaName || mediaType}).
      </p>
    );
  }

  if (mediaType === 'image') {
    return (
      <button
        type="button"
        onClick={() => onOpenImage(dataUrl, mediaName || 'Community image')}
        className="block rounded-lg overflow-hidden border border-slate-200 max-w-md hover:border-blue-400 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600/40"
      >
        <img
          src={dataUrl}
          alt={mediaName || 'Attached study image'}
          className="max-h-72 w-auto object-contain bg-slate-50"
        />
      </button>
    );
  }

  return (
    <div className="max-w-md p-3 bg-slate-50 border border-slate-200 rounded-lg space-y-1.5">
      <div className="flex items-center gap-1.5 text-xs text-slate-600">
        <FileAudio className="w-3.5 h-3.5 shrink-0" />
        <span className="truncate">{mediaName || 'Voice note'}</span>
      </div>
      <audio controls src={dataUrl} className="w-full h-9" preload="metadata" />
    </div>
  );
}

function useMediaComposer() {
  const [media, setMedia] = useState<PreparedMedia | null>(null);
  const [mediaBusy, setMediaBusy] = useState(false);
  const [mediaError, setMediaError] = useState('');
  const [recording, setRecording] = useState(false);
  const [recordSeconds, setRecordSeconds] = useState(0);

  const recorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const timerRef = useRef<number | null>(null);

  const stopRecordingCleanup = () => {
    if (timerRef.current !== null) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    setRecording(false);
  };

  useEffect(() => {
    return () => {
      if (recorderRef.current && recorderRef.current.state !== 'inactive') {
        recorderRef.current.stop();
      }
      stopRecordingCleanup();
    };
  }, []);

  const handleImagePick = async (file: File | null) => {
    if (!file) return;
    setMediaBusy(true);
    setMediaError('');
    try {
      const prepared = await compressImageFile(file);
      setMedia(prepared);
    } catch (err) {
      setMediaError(err instanceof Error ? err.message : 'Could not attach image.');
    } finally {
      setMediaBusy(false);
    }
  };

  const handleAudioPick = async (file: File | null) => {
    if (!file) return;
    setMediaBusy(true);
    setMediaError('');
    try {
      const prepared = await prepareAudioBlob(file, file.name);
      setMedia(prepared);
    } catch (err) {
      setMediaError(err instanceof Error ? err.message : 'Could not attach audio file.');
    } finally {
      setMediaBusy(false);
    }
  };

  const startRecording = async () => {
    setMediaError('');
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
      setMediaError('Voice recording is not supported in this browser. You can upload an audio file instead.');
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;
      chunksRef.current = [];

      const options: MediaRecorderOptions = { audioBitsPerSecond: 24000 };
      const mimeCandidate = MediaRecorder.isTypeSupported('audio/webm;codecs=opus')
        ? 'audio/webm;codecs=opus'
        : MediaRecorder.isTypeSupported('audio/mp4')
        ? 'audio/mp4'
        : '';
      if (mimeCandidate) options.mimeType = mimeCandidate;

      const recorder = new MediaRecorder(stream, options);
      recorderRef.current = recorder;

      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) chunksRef.current.push(ev.data);
      };

      recorder.onstop = async () => {
        stopRecordingCleanup();
        const blob = new Blob(chunksRef.current, {
          type: (recorder.mimeType || 'audio/webm').split(';')[0],
        });
        setMediaBusy(true);
        try {
          const prepared = await prepareAudioBlob(blob, `voice-note-${Date.now()}.webm`);
          setMedia(prepared);
        } catch (err) {
          setMediaError(err instanceof Error ? err.message : 'Could not save voice note.');
        } finally {
          setMediaBusy(false);
        }
      };

      recorder.start();
      setRecording(true);
      setRecordSeconds(0);
      timerRef.current = window.setInterval(() => {
        setRecordSeconds((s) => {
          if (s >= 44) {
            recorder.stop();
            return 45;
          }
          return s + 1;
        });
      }, 1000);
    } catch {
      setMediaError('Microphone permission denied. Allow mic access or upload an audio file.');
      stopRecordingCleanup();
    }
  };

  const stopRecording = () => {
    if (recorderRef.current && recorderRef.current.state !== 'inactive') {
      recorderRef.current.stop();
    }
  };

  const clearMedia = () => {
    setMedia(null);
    setMediaError('');
    setRecordSeconds(0);
  };

  return {
    media,
    mediaBusy,
    mediaError,
    recording,
    recordSeconds,
    handleImagePick,
    handleAudioPick,
    startRecording,
    stopRecording,
    clearMedia,
  };
}

function ReplyThread({
  post,
  profile,
  isAdmin,
  onOpenImage,
  onReplyCountDelta,
  onBestSolutionUpdated,
  onRequestReport,
}: {
  post: CommunityPost;
  profile: UserProfile;
  isAdmin: boolean;
  onOpenImage: (url: string, alt: string) => void;
  onReplyCountDelta: (postId: string, delta: number) => void;
  onBestSolutionUpdated: (postId: string, bestReplyId: string) => void;
  onRequestReport: (target: ReportTarget) => void;
}) {
  const [replies, setReplies] = useState<CommunityReply[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [body, setBody] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);

  const imgInputRef = useRef<HTMLInputElement>(null);
  const audInputRef = useRef<HTMLInputElement>(null);
  const composer = useMediaComposer();

  const isPostAuthor = post.authorUid === profile.uid;

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError('');
    fetchPostReplies(post.id, post.department)
      .then((list) => {
        if (!cancelled) setReplies(list);
      })
      .catch((err) => {
        if (!cancelled) setError(err instanceof Error ? err.message : 'Could not load replies.');
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [post.id, post.department]);

  const sortedReplies = useMemo(() => {
    return [...replies].sort((a, b) => {
      const aBest = a.isBestSolution || post.bestReplyId === a.id ? 1 : 0;
      const bBest = b.isBestSolution || post.bestReplyId === b.id ? 1 : 0;
      return bBest - aBest;
    });
  }, [replies, post.bestReplyId]);

  const handleSubmitReply = async (e: React.FormEvent) => {
    e.preventDefault();
    if ((!body.trim() && !composer.media) || submitting) return;
    setSubmitting(true);
    setError('');
    try {
      const created = await createCommunityReply({
        profile,
        post,
        body,
        media: composer.media,
      });
      setReplies((prev) => [...prev, created]);
      setBody('');
      composer.clearMedia();
      onReplyCountDelta(post.id, 1);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not send reply.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleDeleteReply = async (reply: CommunityReply) => {
    try {
      await deleteCommunityReply(post, reply);
      setReplies((prev) => prev.filter((r) => r.id !== reply.id));
      onReplyCountDelta(post.id, -1);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not delete reply.');
    }
  };

  const handleUpvoteReply = async (reply: CommunityReply) => {
    if (busyId === reply.id) return;
    setBusyId(reply.id);
    setError('');
    try {
      const next = await toggleReplyUpvote(post.id, reply, profile.uid);
      setReplies((prev) =>
        prev.map((r) =>
          r.id === reply.id
            ? { ...r, upvoteCount: next.upvoteCount, upvoterUids: next.upvoterUids }
            : r
        )
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not upvote reply.');
    } finally {
      setBusyId(null);
    }
  };

  const handleMarkBest = async (reply: CommunityReply) => {
    if (!isPostAuthor || busyId === reply.id) return;
    setBusyId(reply.id);
    setError('');
    try {
      const { bestReplyId } = await markBestSolution(post, reply, replies);
      setReplies((prev) =>
        prev.map((r) => ({
          ...r,
          isBestSolution: r.id === bestReplyId,
        }))
      );
      onBestSolutionUpdated(post.id, bestReplyId);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not update Best Solution.');
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="pt-4 mt-4 border-t border-slate-200 space-y-4">
      {loading ? (
        <p className="text-xs text-slate-500">Loading replies...</p>
      ) : sortedReplies.length === 0 ? (
        <p className="text-xs text-slate-500">No replies yet. Help out by sharing your approach.</p>
      ) : (
        <div className="space-y-3">
          {sortedReplies.map((reply) => {
            const isBest = Boolean(reply.isBestSolution || post.bestReplyId === reply.id);
            const upvoters = Array.isArray(reply.upvoterUids) ? reply.upvoterUids : [];
            const hasUpvoted = upvoters.includes(profile.uid);
            const upvoteCount = typeof reply.upvoteCount === 'number' ? reply.upvoteCount : upvoters.length;

            return (
              <div
                key={reply.id}
                className={`p-3.5 rounded-lg border space-y-2 ${
                  isBest
                    ? 'bg-emerald-50/60 border-emerald-300'
                    : 'bg-slate-50 border-slate-200/80'
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
                  <div className="flex flex-wrap items-center gap-2">
                    <span>
                      <strong className="font-medium text-slate-800">{reply.authorName}</strong>
                      {' · '}
                      {getClassLabel(reply.authorClass)}
                      {' · '}
                      {formatRelativeTime(reply.createdAt)}
                    </span>
                    {isBest && (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 text-[11px] font-semibold text-emerald-800 bg-emerald-100 rounded-md">
                        <Award className="w-3 h-3" />
                        Best Solution
                      </span>
                    )}
                  </div>
                  <div className="flex items-center gap-2.5 shrink-0">
                    {reply.authorUid !== profile.uid && (
                      <button
                        type="button"
                        onClick={() =>
                          onRequestReport({
                            targetType: 'reply',
                            postId: post.id,
                            replyId: reply.id,
                            department: post.department,
                            excerpt: reply.body || `[${reply.mediaType} attachment]`,
                          })
                        }
                        aria-label="Report reply"
                        className="text-slate-400 hover:text-amber-700 transition-colors"
                      >
                        <Flag className="w-3.5 h-3.5" />
                      </button>
                    )}
                    {(reply.authorUid === profile.uid || isAdmin) && (
                      <button
                        type="button"
                        onClick={() => void handleDeleteReply(reply)}
                        aria-label="Delete reply"
                        className="text-slate-400 hover:text-red-700 transition-colors"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>
                {reply.body && (
                  <div className="text-sm text-slate-800 leading-relaxed whitespace-pre-wrap">
                    <MathText text={reply.body} />
                  </div>
                )}
                <MediaAttachment
                  mediaId={reply.mediaId}
                  mediaType={reply.mediaType}
                  mediaName={reply.mediaName}
                  onOpenImage={onOpenImage}
                />
                <div className="flex flex-wrap items-center gap-3 pt-1">
                  <button
                    type="button"
                    disabled={busyId === reply.id}
                    onClick={() => void handleUpvoteReply(reply)}
                    className={`inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium rounded-md border transition-colors ${
                      hasUpvoted
                        ? 'bg-blue-50 text-blue-700 border-blue-200'
                        : 'bg-white text-slate-600 border-slate-200 hover:text-slate-900'
                    }`}
                  >
                    <ThumbsUp className="w-3 h-3" />
                    <span className="font-mono tabular-nums">{upvoteCount}</span>
                  </button>
                  {isPostAuthor && (
                    <button
                      type="button"
                      disabled={busyId === reply.id}
                      onClick={() => void handleMarkBest(reply)}
                      className={`inline-flex items-center gap-1 text-[11px] font-medium transition-colors ${
                        isBest
                          ? 'text-emerald-700 hover:text-slate-600'
                          : 'text-slate-500 hover:text-emerald-700'
                      }`}
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      {isBest ? 'Remove Best Solution' : 'Mark Best Solution'}
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Reply composer */}
      <form onSubmit={(e) => void handleSubmitReply(e)} className="space-y-2.5">
        <textarea
          rows={2}
          maxLength={2000}
          value={body}
          onChange={(e) => setBody(e.target.value)}
          placeholder="Write a reply, shortcut, or LaTeX formula like $x^2 + 1$..."
          className="w-full px-3 py-2 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600/30"
        />

        {composer.media && (
          <div className="flex items-center justify-between gap-3 px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs">
            <span className="truncate text-slate-700">
              Attached {composer.media.mediaType}: {composer.media.fileName} (
              {Math.max(1, Math.round(composer.media.sizeBytes / 1024))} KB)
            </span>
            <button
              type="button"
              onClick={composer.clearMedia}
              className="text-slate-500 hover:text-slate-900"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {(error || composer.mediaError) && (
          <p role="alert" className="text-xs text-red-700">
            {error || composer.mediaError}
          </p>
        )}

        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <input
              ref={imgInputRef}
              type="file"
              accept="image/jpeg,image/png,image/webp"
              className="hidden"
              onChange={(e) => {
                void composer.handleImagePick(e.target.files?.[0] ?? null);
                e.target.value = '';
              }}
            />
            <input
              ref={audInputRef}
              type="file"
              accept="audio/*"
              className="hidden"
              onChange={(e) => {
                void composer.handleAudioPick(e.target.files?.[0] ?? null);
                e.target.value = '';
              }}
            />
            <button
              type="button"
              disabled={composer.mediaBusy || composer.recording}
              onClick={() => imgInputRef.current?.click()}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs text-slate-600 hover:text-slate-900 bg-slate-100 hover:bg-slate-200 rounded-md transition-colors disabled:opacity-50"
            >
              <ImagePlus className="w-3.5 h-3.5" />
              Image
            </button>
            <button
              type="button"
              disabled={composer.mediaBusy}
              onClick={() =>
                composer.recording ? composer.stopRecording() : void composer.startRecording()
              }
              className={`inline-flex items-center gap-1 px-2.5 py-1.5 text-xs rounded-md transition-colors disabled:opacity-50 ${
                composer.recording
                  ? 'bg-red-50 text-red-700 border border-red-200'
                  : 'text-slate-600 hover:text-slate-900 bg-slate-100 hover:bg-slate-200'
              }`}
            >
              {composer.recording ? (
                <>
                  <Square className="w-3 h-3 fill-current" />
                  Stop ({composer.recordSeconds}s)
                </>
              ) : (
                <>
                  <Mic className="w-3.5 h-3.5" />
                  Voice
                </>
              )}
            </button>
            <button
              type="button"
              disabled={composer.mediaBusy || composer.recording}
              onClick={() => audInputRef.current?.click()}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs text-slate-600 hover:text-slate-900 bg-slate-100 hover:bg-slate-200 rounded-md transition-colors disabled:opacity-50"
            >
              <FileAudio className="w-3.5 h-3.5" />
              Audio
            </button>
          </div>

          <button
            type="submit"
            disabled={submitting || composer.mediaBusy || composer.recording || (!body.trim() && !composer.media)}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-medium text-white bg-blue-700 hover:bg-blue-800 disabled:opacity-50 rounded-md transition-colors whitespace-nowrap"
          >
            {submitting ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Send className="w-3.5 h-3.5" />}
            Reply
          </button>
        </div>
      </form>
    </div>
  );
}

export function CommunityView({
  profile,
  initialDraft,
  onDraftConsumed,
}: CommunityViewProps) {
  const deptId = getDepartmentForExam(profile.activeExam);
  const dept = DEPARTMENT_CATALOG[deptId];
  const isAdmin = isAdminUser(profile.email);

  const [posts, setPosts] = useState<CommunityPost[]>([]);
  const [loading, setLoading] = useState(true);
  const [feedError, setFeedError] = useState('');
  const [notice, setNotice] = useState('');

  const [categoryFilter, setCategoryFilter] = useState<'all' | CommunityCategory>('all');
  const [search, setSearch] = useState('');
  const [openPostId, setOpenPostId] = useState<string | null>(null);
  const [lightbox, setLightbox] = useState<{ url: string; alt: string } | null>(null);
  const [upvoteBusyId, setUpvoteBusyId] = useState<string | null>(null);

  // Report modal state
  const [reportTarget, setReportTarget] = useState<ReportTarget | null>(null);
  const [reportReason, setReportReason] = useState<CommunityReportReason>('spam');
  const [reportNote, setReportNote] = useState('');
  const [reportSubmitting, setReportSubmitting] = useState(false);

  // Post composer state
  const [category, setCategory] = useState<CommunityCategory>('doubt');
  const [subject, setSubject] = useState('');
  const [body, setBody] = useState('');
  const [posting, setPosting] = useState(false);
  const [postError, setPostError] = useState('');

  const imageInputRef = useRef<HTMLInputElement>(null);
  const audioInputRef = useRef<HTMLInputElement>(null);
  const bodyRef = useRef<HTMLTextAreaElement>(null);
  const composer = useMediaComposer();

  // Apply one-tap Ask in Community draft
  useEffect(() => {
    if (!initialDraft) return;
    setCategory(initialDraft.category);
    setSubject(initialDraft.subject);
    setBody(initialDraft.body);
    onDraftConsumed?.();
    window.setTimeout(() => bodyRef.current?.focus(), 60);
  }, [initialDraft, onDraftConsumed]);

  useEffect(() => {
    setLoading(true);
    setFeedError('');
    setOpenPostId(null);
    const unsub = subscribeDepartmentPosts(
      deptId,
      (list) => {
        setPosts(list);
        setLoading(false);
      },
      (err) => {
        setFeedError(
          err.message.includes('Missing or insufficient permissions')
            ? 'Could not load community posts. Ensure your account email is verified.'
            : err.message
        );
        setLoading(false);
      }
    );
    return unsub;
  }, [deptId]);

  const filteredPosts = useMemo(() => {
    const q = search.trim().toLowerCase();
    return posts.filter((p) => {
      if (categoryFilter !== 'all' && p.category !== categoryFilter) return false;
      if (q) {
        const hay = `${p.body} ${p.authorName} ${p.subject} ${p.category}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [posts, categoryFilter, search]);

  const handleCreatePost = async (e: React.FormEvent) => {
    e.preventDefault();
    if ((!body.trim() && !composer.media) || posting) return;
    setPosting(true);
    setPostError('');
    try {
      await createCommunityPost({
        profile,
        department: deptId,
        category,
        subject,
        body,
        media: composer.media,
      });
      setBody('');
      composer.clearMedia();
    } catch (err) {
      setPostError(err instanceof Error ? err.message : 'Could not publish your post.');
    } finally {
      setPosting(false);
    }
  };

  const handleDeletePost = async (post: CommunityPost) => {
    try {
      await deleteCommunityPost(post);
      if (openPostId === post.id) setOpenPostId(null);
    } catch (err) {
      setFeedError(err instanceof Error ? err.message : 'Could not delete post.');
    }
  };

  const handleUpvotePost = async (post: CommunityPost) => {
    if (upvoteBusyId === post.id) return;
    setUpvoteBusyId(post.id);
    setFeedError('');
    try {
      const next = await togglePostUpvote(post, profile.uid);
      setPosts((prev) =>
        prev.map((p) =>
          p.id === post.id
            ? { ...p, upvoteCount: next.upvoteCount, upvoterUids: next.upvoterUids }
            : p
        )
      );
    } catch (err) {
      setFeedError(err instanceof Error ? err.message : 'Could not upvote post.');
    } finally {
      setUpvoteBusyId(null);
    }
  };

  const handleSubmitReport = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reportTarget || reportSubmitting) return;
    setReportSubmitting(true);
    setFeedError('');
    try {
      await createCommunityReport({
        profile,
        targetType: reportTarget.targetType,
        postId: reportTarget.postId,
        replyId: reportTarget.replyId,
        department: reportTarget.department,
        reason: reportReason,
        note: reportNote,
        excerpt: reportTarget.excerpt,
      });
      setReportTarget(null);
      setReportNote('');
      setReportReason('spam');
      setNotice('Report sent for review. Thank you for helping keep the community clean.');
      window.setTimeout(() => setNotice(''), 3500);
    } catch (err) {
      setFeedError(err instanceof Error ? err.message : 'Could not submit report.');
    } finally {
      setReportSubmitting(false);
    }
  };

  const handleReplyCountDelta = (postId: string, delta: number) => {
    setPosts((prev) =>
      prev.map((p) =>
        p.id === postId ? { ...p, replyCount: Math.max(0, p.replyCount + delta) } : p
      )
    );
  };

  const handleBestSolutionUpdated = (postId: string, bestReplyId: string) => {
    setPosts((prev) =>
      prev.map((p) => (p.id === postId ? { ...p, bestReplyId } : p))
    );
  };

  return (
    <div className="max-w-4xl space-y-6">
      <div>
        <p className="text-xs text-slate-500 mb-1">
          {dept.shortName} Department · Shared student feed · Switch active exam in sidebar to change department
        </p>
        <h1 className="font-display text-2xl lg:text-3xl font-bold text-slate-900 tracking-tight">
          {dept.name}
        </h1>
        <p className="text-sm text-slate-600 mt-1">{dept.description}</p>
      </div>

      {notice && (
        <div className="px-4 py-3 bg-emerald-50 border border-emerald-200 rounded-lg text-xs font-medium text-emerald-800">
          {notice}
        </div>
      )}

      {/* Composer */}
      <form
        onSubmit={(e) => void handleCreatePost(e)}
        className="bg-white border border-slate-200 rounded-xl p-5 space-y-4"
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
            {CATEGORIES.map((c) => (
              <button
                key={c.id}
                type="button"
                onClick={() => setCategory(c.id)}
                className={`px-3 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                  category === c.id
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {c.label}
              </button>
            ))}
          </div>

          <select
            value={subject}
            onChange={(e) => setSubject(e.target.value)}
            aria-label="Subject tag"
            className="px-3 py-1.5 text-xs bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600/30"
          >
            <option value="">All subjects</option>
            {dept.subjects.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>
        </div>

        <textarea
          ref={bodyRef}
          rows={3}
          maxLength={2500}
          value={body}
          onChange={(e) => setBody(e.target.value)}
          placeholder={`Share a ${dept.shortName} doubt, solution photo, voice note, or math formula like $\\frac{a}{b}$...`}
          className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600/30 resize-y"
        />

        {composer.media && (
          <div className="p-3 bg-slate-50 border border-slate-200 rounded-lg flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              {composer.media.mediaType === 'image' ? (
                <img
                  src={composer.media.dataUrl}
                  alt="Preview"
                  className="w-14 h-14 object-cover rounded-md border border-slate-200 shrink-0"
                />
              ) : (
                <audio controls src={composer.media.dataUrl} className="h-9 max-w-[240px]" />
              )}
              <div className="min-w-0">
                <p className="text-xs font-medium text-slate-800 truncate">
                  {composer.media.fileName}
                </p>
                <p className="text-[11px] font-mono text-slate-500 tabular-nums">
                  {Math.max(1, Math.round(composer.media.sizeBytes / 1024))} KB
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={composer.clearMedia}
              aria-label="Remove attachment"
              className="p-1 text-slate-500 hover:text-slate-900"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        {(postError || composer.mediaError) && (
          <p role="alert" className="text-xs text-red-700">
            {postError || composer.mediaError}
          </p>
        )}

        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
          <div className="flex flex-wrap items-center gap-2">
            <input
              ref={imageInputRef}
              type="file"
              accept="image/jpeg,image/png,image/webp"
              className="hidden"
              onChange={(e) => {
                void composer.handleImagePick(e.target.files?.[0] ?? null);
                e.target.value = '';
              }}
            />
            <input
              ref={audioInputRef}
              type="file"
              accept="audio/*"
              className="hidden"
              onChange={(e) => {
                void composer.handleAudioPick(e.target.files?.[0] ?? null);
                e.target.value = '';
              }}
            />
            <button
              type="button"
              disabled={composer.mediaBusy || composer.recording}
              onClick={() => imageInputRef.current?.click()}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors disabled:opacity-50"
            >
              <ImagePlus className="w-3.5 h-3.5" />
              Image
            </button>
            <button
              type="button"
              disabled={composer.mediaBusy}
              onClick={() =>
                composer.recording ? composer.stopRecording() : void composer.startRecording()
              }
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg transition-colors disabled:opacity-50 ${
                composer.recording
                  ? 'bg-red-50 text-red-700 border border-red-200'
                  : 'text-slate-700 bg-slate-100 hover:bg-slate-200'
              }`}
            >
              {composer.recording ? (
                <>
                  <Square className="w-3 h-3 fill-current" />
                  Stop ({composer.recordSeconds}s / 45s)
                </>
              ) : (
                <>
                  <Mic className="w-3.5 h-3.5" />
                  Record voice
                </>
              )}
            </button>
            <button
              type="button"
              disabled={composer.mediaBusy || composer.recording}
              onClick={() => audioInputRef.current?.click()}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors disabled:opacity-50"
            >
              <FileAudio className="w-3.5 h-3.5" />
              Audio file
            </button>
            {composer.mediaBusy && (
              <span className="inline-flex items-center gap-1 text-xs text-slate-500">
                <Loader2 className="w-3 h-3 animate-spin" />
                Preparing...
              </span>
            )}
          </div>

          <button
            type="submit"
            disabled={posting || composer.mediaBusy || composer.recording || (!body.trim() && !composer.media)}
            className="inline-flex items-center gap-1.5 px-5 py-2 text-sm font-medium text-white bg-blue-700 hover:bg-blue-800 disabled:opacity-50 rounded-lg transition-colors whitespace-nowrap"
          >
            {posting ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
            {posting ? 'Posting...' : `Post to ${dept.shortName}`}
          </button>
        </div>
      </form>

      {/* Filter Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg overflow-x-auto">
          <button
            type="button"
            onClick={() => setCategoryFilter('all')}
            className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
              categoryFilter === 'all'
                ? 'bg-white text-slate-900 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            All
          </button>
          {CATEGORIES.map((c) => (
            <button
              key={c.id}
              type="button"
              onClick={() => setCategoryFilter(c.id)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                categoryFilter === c.id
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {c.label}
            </button>
          ))}
        </div>

        <div className="relative">
          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search posts"
            className="pl-8 pr-3 py-2 text-xs bg-white border border-slate-200 rounded-lg w-52 focus:outline-none focus:ring-2 focus:ring-blue-600/30"
          />
        </div>
      </div>

      {feedError && (
        <p role="alert" className="text-sm text-red-700">
          {feedError}
        </p>
      )}

      {/* Feed */}
      {loading ? (
        <div className="space-y-3">
          {[1, 2].map((i) => (
            <div key={i} className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
              <div className="h-3 w-48 bg-slate-100 rounded skeleton-pulse" />
              <div className="h-4 w-full bg-slate-100 rounded skeleton-pulse" />
              <div className="h-4 w-2/3 bg-slate-100 rounded skeleton-pulse" />
            </div>
          ))}
        </div>
      ) : filteredPosts.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-xl p-10 text-center">
          <Users className="w-8 h-8 text-slate-400 mx-auto mb-3" />
          <p className="text-sm font-medium text-slate-900">
            {posts.length === 0
              ? `No posts in ${dept.shortName} yet`
              : 'No posts match your filter'}
          </p>
          <p className="text-xs text-slate-500 mt-1 max-w-sm mx-auto">
            {posts.length === 0
              ? `Be the first to share a ${dept.shortName} doubt, photo, or voice note with fellow students.`
              : 'Try clearing your search or switching back to All categories.'}
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {filteredPosts.map((post) => {
            const isOpen = openPostId === post.id;
            const upvoters = Array.isArray(post.upvoterUids) ? post.upvoterUids : [];
            const hasUpvoted = upvoters.includes(profile.uid);
            const upvoteCount = typeof post.upvoteCount === 'number' ? post.upvoteCount : upvoters.length;

            return (
              <article
                key={post.id}
                className="bg-white border border-slate-200 rounded-xl p-5 space-y-3"
              >
                <div className="flex items-start justify-between gap-4">
                  <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 leading-relaxed">
                    <span>
                      <strong className="font-medium text-slate-900">{post.authorName}</strong>
                      {' · '}
                      {getClassLabel(post.authorClass)}
                      {' · '}
                      {formatRelativeTime(post.createdAt)}
                      {' · '}
                      <span className="capitalize">{post.category}</span>
                      {post.subject ? ` · ${post.subject}` : ''}
                    </span>
                    {post.bestReplyId && (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 text-[11px] font-medium text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-md">
                        <Award className="w-3 h-3" />
                        Solved
                      </span>
                    )}
                  </div>
                  <div className="flex items-center gap-2.5 shrink-0">
                    {post.authorUid !== profile.uid && (
                      <button
                        type="button"
                        onClick={() =>
                          setReportTarget({
                            targetType: 'post',
                            postId: post.id,
                            department: post.department,
                            excerpt: post.body || `[${post.mediaType} attachment]`,
                          })
                        }
                        aria-label="Report post"
                        className="text-slate-400 hover:text-amber-700 transition-colors"
                      >
                        <Flag className="w-3.5 h-3.5" />
                      </button>
                    )}
                    {(post.authorUid === profile.uid || isAdmin) && (
                      <button
                        type="button"
                        onClick={() => void handleDeletePost(post)}
                        aria-label="Delete post"
                        className="text-slate-400 hover:text-red-700 transition-colors"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                </div>

                {post.body && (
                  <div className="text-sm sm:text-[15px] text-slate-900 leading-relaxed whitespace-pre-wrap">
                    <MathText text={post.body} />
                  </div>
                )}

                <MediaAttachment
                  mediaId={post.mediaId}
                  mediaType={post.mediaType}
                  mediaName={post.mediaName}
                  onOpenImage={(url, alt) => setLightbox({ url, alt })}
                />

                <div className="pt-1 flex flex-wrap items-center gap-4">
                  <button
                    type="button"
                    disabled={upvoteBusyId === post.id}
                    onClick={() => void handleUpvotePost(post)}
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium rounded-md border transition-colors ${
                      hasUpvoted
                        ? 'bg-blue-50 text-blue-700 border-blue-200'
                        : 'bg-white text-slate-600 border-slate-200 hover:text-slate-900'
                    }`}
                  >
                    <ThumbsUp className="w-3.5 h-3.5" />
                    <span className="font-mono tabular-nums">{upvoteCount}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setOpenPostId(isOpen ? null : post.id)}
                    className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 hover:text-blue-700 transition-colors"
                  >
                    <MessageSquare className="w-3.5 h-3.5" />
                    <span className="font-mono tabular-nums">{post.replyCount}</span>
                    <span>
                      {post.replyCount === 1 ? 'reply' : 'replies'} · {isOpen ? 'Hide' : 'Reply'}
                    </span>
                  </button>
                </div>

                {isOpen && (
                  <ReplyThread
                    post={post}
                    profile={profile}
                    isAdmin={isAdmin}
                    onOpenImage={(url, alt) => setLightbox({ url, alt })}
                    onReplyCountDelta={handleReplyCountDelta}
                    onBestSolutionUpdated={handleBestSolutionUpdated}
                    onRequestReport={(target) => setReportTarget(target)}
                  />
                )}
              </article>
            );
          })}
        </div>
      )}

      {/* Report Modal */}
      {reportTarget && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/60 flex items-center justify-center p-4"
          onClick={() => !reportSubmitting && setReportTarget(null)}
        >
          <form
            onSubmit={(e) => void handleSubmitReport(e)}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md bg-white border border-slate-200 rounded-xl p-6 space-y-4 shadow-xl"
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 className="font-display text-base font-bold text-slate-900">
                  Report {reportTarget.targetType}
                </h2>
                <p className="text-xs text-slate-500 mt-0.5 line-clamp-2">
                  “{reportTarget.excerpt}”
                </p>
              </div>
              <button
                type="button"
                onClick={() => setReportTarget(null)}
                className="text-slate-400 hover:text-slate-800"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <label className="block space-y-1">
              <span className="text-xs font-medium text-slate-700">Reason</span>
              <select
                value={reportReason}
                onChange={(e) => setReportReason(e.target.value as CommunityReportReason)}
                className="w-full px-3 py-2 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600/30"
              >
                {REPORT_REASONS.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.label}
                  </option>
                ))}
              </select>
            </label>

            <label className="block space-y-1">
              <span className="text-xs font-medium text-slate-700">Optional note</span>
              <textarea
                rows={2}
                maxLength={500}
                value={reportNote}
                onChange={(e) => setReportNote(e.target.value)}
                placeholder="Briefly describe what looks wrong..."
                className="w-full px-3 py-2 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600/30"
              />
            </label>

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setReportTarget(null)}
                className="px-3.5 py-2 text-xs font-medium text-slate-700 border border-slate-200 hover:bg-slate-50 rounded-lg"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={reportSubmitting}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-red-600 hover:bg-red-700 disabled:opacity-60 rounded-lg"
              >
                {reportSubmitting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                Submit report
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Lightbox for full-size study images */}
      {lightbox && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/80 flex items-center justify-center p-4"
          onClick={() => setLightbox(null)}
        >
          <button
            type="button"
            aria-label="Close image preview"
            onClick={() => setLightbox(null)}
            className="absolute top-4 right-4 p-2 text-white/80 hover:text-white bg-slate-900/60 rounded-lg"
          >
            <X className="w-5 h-5" />
          </button>
          <img
            src={lightbox.url}
            alt={lightbox.alt}
            onClick={(e) => e.stopPropagation()}
            className="max-h-[88vh] max-w-[92vw] rounded-lg bg-white object-contain"
          />
        </div>
      )}
    </div>
  );
}
