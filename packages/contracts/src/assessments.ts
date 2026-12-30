import type { Localized } from './cms';

/**
 * Quizzes, assignments and submissions (Step 13, requirements §5: MCQ, matching, ordering,
 * image questions, short answers). Grading runs on the server only; a child never receives
 * the answer key before submitting.
 */

export const QUESTION_KINDS = ['SINGLE', 'MULTIPLE', 'MATCHING', 'ORDERING', 'SHORT'] as const;
export type QuestionKind = (typeof QUESTION_KINDS)[number];

export interface ChoiceOption {
  id: string;
  text: Localized;
}

/** What staff author (and the service stores): the question with its answer key. */
export type QuestionContent =
  | { kind: 'SINGLE'; options: ChoiceOption[]; correct: string }
  | { kind: 'MULTIPLE'; options: ChoiceOption[]; correct: string[] }
  | { kind: 'MATCHING'; pairs: { id: string; left: Localized; right: Localized }[] }
  | { kind: 'ORDERING'; items: ChoiceOption[] /* in the correct order */ }
  | { kind: 'SHORT'; accepted: string[] };

export interface QuizQuestion {
  id: string;
  position: number;
  prompt: Localized;
  /** optional picture (a lesson file id): the "image question" */
  imageFileId: string | null;
  points: number;
  content: QuestionContent;
}

export interface QuizDefinition {
  passPercent: number;
  /** null = unlimited */
  maxAttempts: number | null;
  questions: QuizQuestion[];
}

/** What a child receives: no answer key, choices shuffled. */
export type LearnerQuestionContent =
  | { kind: 'SINGLE' | 'MULTIPLE'; options: ChoiceOption[] }
  | { kind: 'MATCHING'; left: ChoiceOption[]; right: ChoiceOption[] }
  | { kind: 'ORDERING'; items: ChoiceOption[] }
  | { kind: 'SHORT' };

export interface LearnerQuestion {
  id: string;
  prompt: Localized;
  imageFileId: string | null;
  points: number;
  content: LearnerQuestionContent;
}

/** A child's answer to one question. */
export type Answer =
  | { kind: 'SINGLE'; optionId: string | null }
  | { kind: 'MULTIPLE'; optionIds: string[] }
  /** left pair id → chosen right pair id */
  | { kind: 'MATCHING'; matches: Record<string, string> }
  | { kind: 'ORDERING'; order: string[] }
  | { kind: 'SHORT'; text: string };

export interface QuestionResult {
  questionId: string;
  correct: boolean;
  points: number;
  earned: number;
  /** shown after submitting, so the child learns the right answer */
  expected: Answer;
}

export interface AttemptResult {
  number: number;
  score: number;
  maxScore: number;
  percent: number;
  passed: boolean;
  results: QuestionResult[];
  submittedAt: string;
}

export interface LearnerQuiz {
  lessonId: string;
  passPercent: number;
  maxAttempts: number | null;
  attemptsUsed: number;
  bestPercent: number | null;
  passed: boolean;
  questions: LearnerQuestion[];
  lastAttempt: AttemptResult | null;
}

/**
 * Short answers are compared after normalising: case, spaces, Arabic diacritics (tashkeel and
 * tatweel), the alef forms, taa marbuta / haa, alef maqsura / yaa, and Arabic-Indic digits.
 * So «الروبوت» = «الرُّوبوت», «مدرسة» = «مدرسه», «٣» = «3».
 */
export function normalizeAnswer(text: string): string {
  return text
    .normalize('NFKC')
    .toLowerCase()
    .replace(/[ً-ٰٟـ]/g, '') // tashkeel, superscript alef, tatweel
    .replace(/[إأآٱ]/g, 'ا')
    .replace(/ة/g, 'ه')
    .replace(/ى/g, 'ي')
    .replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660))
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();
}

/** One question, all or nothing: clear feedback for children, no partial-credit puzzles. */
export function gradeQuestion(q: QuizQuestion, answer: Answer | undefined): QuestionResult {
  const c = q.content;
  let correct = false;
  let expected: Answer;
  switch (c.kind) {
    case 'SINGLE':
      expected = { kind: 'SINGLE', optionId: c.correct };
      correct = answer?.kind === 'SINGLE' && answer.optionId === c.correct;
      break;
    case 'MULTIPLE': {
      expected = { kind: 'MULTIPLE', optionIds: [...c.correct] };
      const got = answer?.kind === 'MULTIPLE' ? new Set(answer.optionIds) : new Set<string>();
      correct = got.size === c.correct.length && c.correct.every((id) => got.has(id));
      break;
    }
    case 'MATCHING':
      expected = {
        kind: 'MATCHING',
        matches: Object.fromEntries(c.pairs.map((p) => [p.id, p.id])),
      };
      correct = answer?.kind === 'MATCHING' && c.pairs.every((p) => answer.matches[p.id] === p.id);
      break;
    case 'ORDERING':
      expected = { kind: 'ORDERING', order: c.items.map((i) => i.id) };
      correct =
        answer?.kind === 'ORDERING' &&
        answer.order.length === c.items.length &&
        c.items.every((item, i) => answer.order[i] === item.id);
      break;
    case 'SHORT': {
      expected = { kind: 'SHORT', text: c.accepted[0] ?? '' };
      const given = answer?.kind === 'SHORT' ? normalizeAnswer(answer.text) : '';
      correct = given.length > 0 && c.accepted.some((a) => normalizeAnswer(a) === given);
      break;
    }
  }
  return { questionId: q.id, correct, points: q.points, earned: correct ? q.points : 0, expected };
}

export function gradeQuiz(quiz: QuizDefinition, answers: Record<string, Answer>) {
  const results = quiz.questions.map((q) => gradeQuestion(q, answers[q.id]));
  const maxScore = results.reduce((n, r) => n + r.points, 0);
  const score = results.reduce((n, r) => n + r.earned, 0);
  const percent = maxScore ? Math.round((score / maxScore) * 100) : 0;
  return { results, score, maxScore, percent, passed: percent >= quiz.passPercent };
}

// ---------- assignments ----------

export const SUBMISSION_STATUSES = ['SUBMITTED', 'REVIEWED'] as const;
export type SubmissionStatus = (typeof SUBMISSION_STATUSES)[number];

/** Files children attach to a submission: images and PDF, checked by their first bytes. */
export const SUBMISSION_FILE_KINDS = {
  'application/pdf': 'pdf',
  'image/png': 'png',
  'image/jpeg': 'jpg',
  'image/webp': 'webp',
} as const;
export type SubmissionFileMime = keyof typeof SUBMISSION_FILE_KINDS;
export const SUBMISSION_FILE_MAX_BYTES = 10 * 1024 * 1024;
export const SUBMISSION_MAX_FILES = 3;

export interface SubmissionFileInfo {
  id: string;
  name: string;
  mime: SubmissionFileMime;
  size: number;
}

export interface Assignment {
  id: string;
  cohortId: string;
  title: Localized;
  instructions: Localized;
  dueAt: string | null;
  maxScore: number;
  published: boolean;
}

export interface Submission {
  id: string;
  status: SubmissionStatus;
  text: string;
  files: SubmissionFileInfo[];
  late: boolean;
  submittedAt: string;
  score: number | null;
  feedback: string;
  reviewedAt: string | null;
}

/** A child's view of one assignment. */
export interface LearnerAssignment extends Omit<Assignment, 'published' | 'cohortId'> {
  courseName: Localized;
  submission: Submission | null;
}

/** Staff view of a submission. */
export interface StaffSubmission extends Submission {
  childName: string;
  enrollmentId: string;
}
