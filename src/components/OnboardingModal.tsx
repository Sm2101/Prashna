import { useState } from 'react';
import { Check } from 'lucide-react';
import { EXAM_LIST, STUDENT_CLASSES } from '../data/examCatalog';
import { AppFooter } from './AppFooter';
import type { ExamId, StudentClass, UserProfile } from '../types/exam';

interface OnboardingModalProps {
  profile: UserProfile;
  onComplete: (prefs: {
    displayName: string;
    targetExams: ExamId[];
    activeExam: ExamId;
    studentClass: StudentClass;
    dailyGoal: number;
  }) => Promise<void>;
}

export function OnboardingModal({ profile, onComplete }: OnboardingModalProps) {
  const [displayName, setDisplayName] = useState(profile.displayName || '');
  const [selectedExams, setSelectedExams] = useState<ExamId[]>(
    profile.targetExams.length > 0 ? profile.targetExams : ['jee_main']
  );
  const [studentClass, setStudentClass] = useState<StudentClass>(profile.studentClass || 'class_12');
  const [dailyGoal, setDailyGoal] = useState(profile.dailyGoal || 20);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const toggleExam = (examId: ExamId) => {
    setSelectedExams((prev) => {
      if (prev.includes(examId)) {
        if (prev.length === 1) return prev;
        return prev.filter((id) => id !== examId);
      }
      if (prev.length >= 6) return prev;
      return [...prev, examId];
    });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (!displayName.trim()) {
      setError('Please enter your name to personalize your study space.');
      return;
    }
    if (selectedExams.length === 0) {
      setError('Select at least one target exam.');
      return;
    }
    setSaving(true);
    try {
      await onComplete({
        displayName: displayName.trim(),
        targetExams: selectedExams,
        activeExam: selectedExams[0],
        studentClass,
        dailyGoal,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save preferences.');
      setSaving(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F8FAFC] flex flex-col">
      <div className="flex-1 flex items-center justify-center p-6">
        <div className="max-w-2xl w-full bg-white border border-slate-200 rounded-xl p-8">
        <div className="mb-6">
          <p className="text-xs font-medium text-blue-700 mb-1">Welcome to Prashna</p>
          <h1 className="font-display text-2xl font-bold text-slate-900 tracking-tight">
            Set up your study profile
          </h1>
          <p className="text-sm text-slate-600 mt-1">
            You can switch target exams or update your daily question goal anytime later.
          </p>
        </div>

        <form onSubmit={(e) => void handleSubmit(e)} className="space-y-6">
          <div className="grid sm:grid-cols-2 gap-4">
            <label className="block">
              <span className="text-sm font-medium text-slate-700">Your name</span>
              <input
                type="text"
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                maxLength={100}
                placeholder="e.g., Aarav Sharma"
                className="mt-1.5 w-full px-3.5 py-2.5 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600/30 focus:border-blue-600"
              />
            </label>

            <label className="block">
              <span className="text-sm font-medium text-slate-700">Current class</span>
              <select
                value={studentClass}
                onChange={(e) => setStudentClass(e.target.value as StudentClass)}
                className="mt-1.5 w-full px-3.5 py-2.5 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600/30 focus:border-blue-600"
              >
                {STUDENT_CLASSES.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.label}
                  </option>
                ))}
              </select>
            </label>
          </div>

          <div>
            <p className="text-sm font-medium text-slate-700 mb-2">
              Which exams are you preparing for?
            </p>
            <div className="grid sm:grid-cols-2 gap-3">
              {EXAM_LIST.map((exam) => {
                const selected = selectedExams.includes(exam.id);
                return (
                  <button
                    key={exam.id}
                    type="button"
                    onClick={() => toggleExam(exam.id)}
                    className={`flex items-start justify-between gap-3 text-left p-3.5 rounded-lg border transition-colors ${
                      selected
                        ? 'border-blue-600 bg-blue-50/50 text-slate-900'
                        : 'border-slate-200 bg-white text-slate-700 hover:border-slate-300'
                    }`}
                  >
                    <div>
                      <p className="text-sm font-medium text-slate-900">{exam.name}</p>
                      <p className="text-xs text-slate-500 mt-0.5">
                        {exam.conductingBody} · {exam.markingSummary}
                      </p>
                    </div>
                    <span
                      className={`mt-0.5 w-5 h-5 rounded-md flex items-center justify-center shrink-0 border ${
                        selected
                          ? 'bg-blue-700 border-blue-700 text-white'
                          : 'border-slate-300 bg-white'
                      }`}
                    >
                      {selected && <Check className="w-3.5 h-3.5" />}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <div className="flex items-center justify-between mb-1.5">
              <span className="text-sm font-medium text-slate-700">Daily practice goal</span>
              <span className="font-mono text-sm font-semibold text-blue-700 tabular-nums">
                {dailyGoal} questions / day
              </span>
            </div>
            <input
              type="range"
              min={5}
              max={100}
              step={5}
              value={dailyGoal}
              onChange={(e) => setDailyGoal(Number(e.target.value))}
              className="w-full accent-blue-700"
            />
            <div className="flex justify-between text-xs text-slate-400 font-mono tabular-nums mt-1">
              <span>5</span>
              <span>25</span>
              <span>50</span>
              <span>75</span>
              <span>100</span>
            </div>
          </div>

          {error && (
            <p role="alert" className="text-sm text-red-700">
              {error}
            </p>
          )}

          <div className="flex justify-end pt-2">
            <button
              type="submit"
              disabled={saving}
              className="px-5 py-2.5 text-sm font-medium text-white bg-blue-700 hover:bg-blue-800 disabled:opacity-60 rounded-lg transition-colors whitespace-nowrap"
            >
              {saving ? 'Saving profile...' : 'Enter workspace'}
            </button>
          </div>
        </form>
        </div>
      </div>
      <AppFooter />
    </div>
  );
}
