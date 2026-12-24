import { useRef, useState } from 'react';
import {
  Calendar,
  Camera,
  Check,
  CheckCircle2,
  LogOut,
  Save,
  Trash2,
  User as UserIcon,
} from 'lucide-react';
import { EXAM_LIST, getExamSpec, STUDENT_CLASSES } from '../data/examCatalog';
import { updateUserProfileDetails } from '../lib/db';
import { syncLeaderboardEntry } from '../lib/leaderboardDb';
import { syncPublicProfile } from '../lib/socialDb';
import { PWAInstallButton } from './PWAInstallButton';
import { ShareButton } from './ShareButton';
import type { ExamId, StudentClass, UserProfile } from '../types/exam';

interface ProfileViewProps {
  profile: UserProfile;
  onProfileUpdated: (next: UserProfile) => void;
  onSignOut: () => void;
}

const TARGET_DATE_STORAGE_PREFIX = 'prashna_target_date_';

function compressAvatarToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Could not read the selected image.'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Invalid image file.'));
      img.onload = () => {
        const size = 220;
        const canvas = document.createElement('canvas');
        canvas.width = size;
        canvas.height = size;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Image processing unavailable on this browser.'));
          return;
        }
        // Center-crop square
        const minSide = Math.min(img.width, img.height);
        const sx = (img.width - minSide) / 2;
        const sy = (img.height - minSide) / 2;
        ctx.drawImage(img, sx, sy, minSide, minSide, 0, 0, size, size);

        let quality = 0.78;
        let dataUrl = canvas.toDataURL('image/jpeg', quality);
        while (dataUrl.length > 130000 && quality > 0.35) {
          quality -= 0.1;
          dataUrl = canvas.toDataURL('image/jpeg', quality);
        }
        if (dataUrl.length > 138000) {
          reject(new Error('Image is still too large after compression. Try a simpler photo.'));
          return;
        }
        resolve(dataUrl);
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}

export function getStoredTargetDate(profile: UserProfile, exam: ExamId): string {
  const fromProfile = profile.targetExamDates?.[exam];
  if (fromProfile && /^\d{4}-\d{2}-\d{2}$/.test(fromProfile)) return fromProfile;
  try {
    const local = window.localStorage.getItem(`${TARGET_DATE_STORAGE_PREFIX}${exam}`) ?? '';
    if (/^\d{4}-\d{2}-\d{2}$/.test(local)) return local;
  } catch {
    // ignore storage errors
  }
  return '';
}

export function ProfileView({ profile, onProfileUpdated, onSignOut }: ProfileViewProps) {
  const [displayName, setDisplayName] = useState(profile.displayName);
  const [studentClass, setStudentClass] = useState<StudentClass>(profile.studentClass);
  const [targetExams, setTargetExams] = useState<ExamId[]>(profile.targetExams);
  const [activeExam, setActiveExam] = useState<ExamId>(profile.activeExam);
  const [dailyGoal, setDailyGoal] = useState(profile.dailyGoal);
  const [avatarDataUrl, setAvatarDataUrl] = useState(profile.avatarDataUrl ?? '');

  // Editable target exam date per exam
  const [targetDates, setTargetDates] = useState<Partial<Record<ExamId, string>>>(() => {
    const initial: Partial<Record<ExamId, string>> = { ...(profile.targetExamDates ?? {}) };
    for (const exam of EXAM_LIST) {
      if (!initial[exam.id]) {
        const stored = getStoredTargetDate(profile, exam.id);
        if (stored) initial[exam.id] = stored;
      }
    }
    return initial;
  });

  const [saving, setSaving] = useState(false);
  const [savedNotice, setSavedNotice] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [uploadingPhoto, setUploadingPhoto] = useState(false);

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const accuracy =
    profile.totalAttempted > 0
      ? Math.round((profile.totalCorrect / profile.totalAttempted) * 100)
      : 0;

  const initials = (displayName.trim() || profile.displayName || 'S')
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? '')
    .join('');

  const handleToggleTargetExam = (examId: ExamId) => {
    setTargetExams((prev) => {
      if (prev.includes(examId)) {
        if (prev.length === 1) return prev;
        const next = prev.filter((id) => id !== examId);
        if (!next.includes(activeExam)) setActiveExam(next[0]);
        return next;
      }
      return [...prev, examId].slice(0, 6);
    });
  };

  const handlePhotoChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setErrorMsg('');
    setUploadingPhoto(true);
    try {
      const dataUrl = await compressAvatarToDataUrl(file);
      setAvatarDataUrl(dataUrl);
      setSavedNotice(false);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to upload photo.');
    } finally {
      setUploadingPhoto(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    setSavedNotice(false);

    const trimmedName = displayName.trim();
    if (!trimmedName) {
      setErrorMsg('Please enter your name.');
      return;
    }

    const safeExams = targetExams.length > 0 ? targetExams : [activeExam];
    const safeActive = safeExams.includes(activeExam) ? activeExam : safeExams[0];
    const safeGoal = Math.max(5, Math.min(200, Math.round(dailyGoal || 20)));

    const cleanDates: Partial<Record<ExamId, string>> = {};
    for (const [k, v] of Object.entries(targetDates)) {
      if (typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v)) {
        cleanDates[k as ExamId] = v;
      }
    }

    setSaving(true);
    try {
      await updateUserProfileDetails(profile.uid, {
        displayName: trimmedName,
        studentClass,
        targetExams: safeExams,
        activeExam: safeActive,
        dailyGoal: safeGoal,
        avatarDataUrl,
        targetExamDates: cleanDates,
      });

      // Mirror target dates locally for instant countdown sync
      try {
        for (const exam of EXAM_LIST) {
          const val = cleanDates[exam.id];
          if (val) {
            window.localStorage.setItem(`${TARGET_DATE_STORAGE_PREFIX}${exam.id}`, val);
          } else {
            window.localStorage.removeItem(`${TARGET_DATE_STORAGE_PREFIX}${exam.id}`);
          }
        }
      } catch {
        // ignore storage errors
      }

      const nextProfile: UserProfile = {
        ...profile,
        displayName: trimmedName,
        studentClass,
        targetExams: safeExams,
        activeExam: safeActive,
        dailyGoal: safeGoal,
        avatarDataUrl,
        targetExamDates: cleanDates,
      };
      onProfileUpdated(nextProfile);
      void syncLeaderboardEntry(nextProfile);
      void syncPublicProfile(nextProfile);
      setSavedNotice(true);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Could not save profile changes.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="max-w-3xl mx-auto space-y-6">
      <div>
        <h1 className="font-display text-2xl sm:text-3xl font-bold text-slate-900 tracking-tight">
          Student Profile
        </h1>
        <p className="text-sm text-slate-500 mt-1">
          Manage your photo, academic details, target exams, and exam countdown dates.
        </p>
      </div>

      {/* Top identity summary + Avatar uploader */}
      <form onSubmit={(e) => void handleSave(e)} className="space-y-6">
        <section className="bg-white border border-slate-200 rounded-2xl p-6 flex flex-col sm:flex-row sm:items-center gap-6">
          <div className="relative w-24 h-24 shrink-0">
            {avatarDataUrl ? (
              <img
                src={avatarDataUrl}
                alt={displayName || 'Profile picture'}
                className="w-24 h-24 rounded-full object-cover border border-slate-200"
              />
            ) : (
              <div className="w-24 h-24 rounded-full bg-blue-50 border border-blue-200 text-blue-700 flex items-center justify-center font-display text-2xl font-bold">
                {initials || <UserIcon className="w-8 h-8" />}
              </div>
            )}
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              disabled={uploadingPhoto}
              aria-label="Upload profile photo"
              className="absolute bottom-0 right-0 w-8 h-8 rounded-full bg-blue-700 hover:bg-blue-800 text-white flex items-center justify-center border-2 border-white transition-colors"
            >
              <Camera className="w-3.5 h-3.5" />
            </button>
            <input
              ref={fileInputRef}
              type="file"
              accept="image/jpeg,image/png,image/webp"
              onChange={(e) => void handlePhotoChange(e)}
              className="hidden"
            />
          </div>

          <div className="flex-1 min-w-0 space-y-2">
            <div>
              <h2 className="font-display text-xl font-bold text-slate-900 truncate">
                {displayName || profile.displayName}
              </h2>
              <p className="text-xs text-slate-500 truncate">
                {profile.username ? (
                  <span className="font-mono font-semibold text-blue-700 mr-1.5">
                    @{profile.username}
                  </span>
                ) : null}
                {profile.username ? '· ' : ''}
                {profile.email}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-600 font-mono tabular-nums">
              <span>{profile.totalAttempted} solved</span>
              <span>·</span>
              <span>{accuracy}% accuracy</span>
              <span>·</span>
              <span>{profile.currentStreak}d streak</span>
              <span>·</span>
              <span>Best {profile.longestStreak}d</span>
            </div>
            <div className="flex items-center gap-3 pt-1">
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="text-xs font-semibold text-blue-700 hover:underline"
              >
                {uploadingPhoto ? 'Optimizing...' : avatarDataUrl ? 'Change photo' : 'Upload photo'}
              </button>
              {avatarDataUrl && (
                <button
                  type="button"
                  onClick={() => {
                    setAvatarDataUrl('');
                    setSavedNotice(false);
                  }}
                  className="inline-flex items-center gap-1 text-xs text-slate-500 hover:text-red-700"
                >
                  <Trash2 className="w-3 h-3" />
                  Remove
                </button>
              )}
            </div>
          </div>
        </section>

        {/* Editable Personal & Academic Details */}
        <section className="bg-white border border-slate-200 rounded-2xl p-6 space-y-5">
          <h3 className="text-sm font-semibold text-slate-900">Academic details</h3>

          <div className="grid sm:grid-cols-2 gap-4">
            <label className="block">
              <span className="text-xs font-medium text-slate-600">Full name</span>
              <input
                type="text"
                maxLength={100}
                value={displayName}
                onChange={(e) => {
                  setDisplayName(e.target.value);
                  setSavedNotice(false);
                }}
                className="mt-1.5 w-full px-3 py-2.5 text-sm bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600/25"
              />
            </label>

            <label className="block">
              <span className="text-xs font-medium text-slate-600">Current class</span>
              <select
                value={studentClass}
                onChange={(e) => {
                  setStudentClass(e.target.value as StudentClass);
                  setSavedNotice(false);
                }}
                className="mt-1.5 w-full px-3 py-2.5 text-sm bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600/25"
              >
                {STUDENT_CLASSES.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.label}
                  </option>
                ))}
              </select>
            </label>

            <label className="block">
              <span className="text-xs font-medium text-slate-600">Primary active exam</span>
              <select
                value={activeExam}
                onChange={(e) => {
                  const next = e.target.value as ExamId;
                  setActiveExam(next);
                  if (!targetExams.includes(next)) {
                    setTargetExams((prev) => [...prev, next].slice(0, 6));
                  }
                  setSavedNotice(false);
                }}
                className="mt-1.5 w-full px-3 py-2.5 text-sm bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600/25"
              >
                {EXAM_LIST.map((ex) => (
                  <option key={ex.id} value={ex.id}>
                    {ex.name}
                  </option>
                ))}
              </select>
            </label>

            <label className="block">
              <span className="text-xs font-medium text-slate-600">Daily question goal</span>
              <input
                type="number"
                min={5}
                max={200}
                value={dailyGoal}
                onChange={(e) => {
                  setDailyGoal(Number(e.target.value));
                  setSavedNotice(false);
                }}
                className="mt-1.5 w-full px-3 py-2.5 text-sm font-mono tabular-nums bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600/25"
              />
            </label>
          </div>

          <div>
            <span className="block text-xs font-medium text-slate-600 mb-2">
              Target exams ({targetExams.length} selected)
            </span>
            <div className="flex flex-wrap gap-2">
              {EXAM_LIST.map((ex) => {
                const selected = targetExams.includes(ex.id);
                return (
                  <button
                    key={ex.id}
                    type="button"
                    onClick={() => {
                      handleToggleTargetExam(ex.id);
                      setSavedNotice(false);
                    }}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg border transition-colors ${
                      selected
                        ? 'bg-blue-700 text-white border-blue-700'
                        : 'bg-slate-50 text-slate-700 border-slate-200 hover:border-blue-400'
                    }`}
                  >
                    {selected && <Check className="w-3.5 h-3.5" />}
                    {ex.shortName}
                  </button>
                );
              })}
            </div>
          </div>
        </section>

        {/* Target Exam Date Setter (moved from Overview) */}
        <section className="bg-white border border-slate-200 rounded-2xl p-6 space-y-4">
          <div className="flex items-center gap-2">
            <Calendar className="w-4 h-4 text-blue-700" />
            <h3 className="text-sm font-semibold text-slate-900">Target exam dates</h3>
          </div>
          <p className="text-xs text-slate-500">
            Set your expected exam date so your Overview shows a live countdown across devices.
          </p>

          <div className="grid sm:grid-cols-2 gap-4">
            {targetExams.map((examId) => {
              const spec = getExamSpec(examId);
              const val = targetDates[examId] ?? '';
              return (
                <label key={examId} className="block">
                  <span className="text-xs font-medium text-slate-700">{spec.name}</span>
                  <input
                    type="date"
                    value={val}
                    onChange={(e) => {
                      setTargetDates((prev) => ({ ...prev, [examId]: e.target.value }));
                      setSavedNotice(false);
                    }}
                    className="mt-1.5 w-full px-3 py-2 text-sm font-mono bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600/25"
                  />
                </label>
              );
            })}
          </div>
        </section>

        {errorMsg && (
          <p role="alert" className="text-xs font-medium text-red-700">
            {errorMsg}
          </p>
        )}

        <div className="flex flex-wrap items-center justify-between gap-3">
          {savedNotice ? (
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700">
              <CheckCircle2 className="w-4 h-4" />
              Profile saved &amp; synced
            </span>
          ) : (
            <span className="text-xs text-slate-500">Changes sync to Leaderboard &amp; Overview.</span>
          )}
          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-blue-700 hover:bg-blue-800 disabled:opacity-60 rounded-lg transition-colors"
          >
            <Save className="w-4 h-4" />
            {saving ? 'Saving...' : 'Save profile'}
          </button>
        </div>
      </form>

      {/* App Utilities & Sign Out (at the very bottom inside Profile tab) */}
      <section className="bg-white border border-slate-200 rounded-2xl p-6 space-y-4">
        <h3 className="text-sm font-semibold text-slate-900">App &amp; account</h3>
        <div className="grid sm:grid-cols-2 gap-3">
          <PWAInstallButton variant="sidebar" />
          <ShareButton variant="sidebar" />
        </div>
        <div className="pt-4 border-t border-slate-100 flex items-center justify-between gap-3">
          <div>
            <p className="text-sm font-medium text-slate-900">Sign out</p>
            <p className="text-xs text-slate-500">Signed in as {profile.email}</p>
          </div>
          <button
            type="button"
            onClick={onSignOut}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-red-700 bg-red-50 hover:bg-red-100 border border-red-200 rounded-lg transition-colors"
          >
            <LogOut className="w-3.5 h-3.5" />
            Sign out
          </button>
        </div>
      </section>
    </div>
  );
}
