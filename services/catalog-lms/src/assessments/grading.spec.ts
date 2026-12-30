import { gradeQuestion, gradeQuiz, normalizeAnswer, type QuizQuestion } from '@masaqy/contracts';

const q = (content: QuizQuestion['content'], points = 1): QuizQuestion => ({
  id: 'q',
  position: 0,
  prompt: { ar: 'سؤال', en: 'Question' },
  imageFileId: null,
  points,
  content,
});
const opts = (...ids: string[]) => ids.map((id) => ({ id, text: { ar: id, en: id } }));

describe('grading', () => {
  it('single choice: only the right option', () => {
    const question = q({ kind: 'SINGLE', options: opts('a', 'b', 'c'), correct: 'b' });
    expect(gradeQuestion(question, { kind: 'SINGLE', optionId: 'b' }).correct).toBe(true);
    expect(gradeQuestion(question, { kind: 'SINGLE', optionId: 'a' }).correct).toBe(false);
    expect(gradeQuestion(question, undefined)).toMatchObject({
      correct: false,
      earned: 0,
      expected: { optionId: 'b' },
    });
  });

  it('multiple choice: exactly the right set, order does not matter', () => {
    const question = q({ kind: 'MULTIPLE', options: opts('a', 'b', 'c'), correct: ['a', 'c'] }, 2);
    expect(gradeQuestion(question, { kind: 'MULTIPLE', optionIds: ['c', 'a'] })).toMatchObject({
      correct: true,
      earned: 2,
    });
    expect(gradeQuestion(question, { kind: 'MULTIPLE', optionIds: ['a'] }).correct).toBe(false);
    expect(gradeQuestion(question, { kind: 'MULTIPLE', optionIds: ['a', 'b', 'c'] }).correct).toBe(
      false,
    );
  });

  it('matching: every pair right', () => {
    const pairs = ['p1', 'p2', 'p3'].map((id) => ({
      id,
      left: { ar: id, en: id },
      right: { ar: id, en: id },
    }));
    const question = q({ kind: 'MATCHING', pairs });
    expect(
      gradeQuestion(question, { kind: 'MATCHING', matches: { p1: 'p1', p2: 'p2', p3: 'p3' } })
        .correct,
    ).toBe(true);
    expect(
      gradeQuestion(question, { kind: 'MATCHING', matches: { p1: 'p2', p2: 'p1', p3: 'p3' } })
        .correct,
    ).toBe(false);
    expect(gradeQuestion(question, { kind: 'MATCHING', matches: { p1: 'p1' } }).correct).toBe(
      false,
    );
  });

  it('ordering: the exact sequence', () => {
    const question = q({ kind: 'ORDERING', items: opts('x', 'y', 'z') });
    expect(gradeQuestion(question, { kind: 'ORDERING', order: ['x', 'y', 'z'] }).correct).toBe(
      true,
    );
    expect(gradeQuestion(question, { kind: 'ORDERING', order: ['y', 'x', 'z'] }).correct).toBe(
      false,
    );
    expect(gradeQuestion(question, { kind: 'ORDERING', order: ['x', 'y'] }).correct).toBe(false);
  });

  it('short answer: forgiving about spelling forms, strict about meaning', () => {
    const question = q({ kind: 'SHORT', accepted: ['الروبوت', 'robot'] });
    for (const text of ['الروبوت', 'الرُّوبُوت', ' الروبوت. ', 'Robot', 'ROBOT!']) {
      expect(gradeQuestion(question, { kind: 'SHORT', text }).correct).toBe(true);
    }
    for (const text of ['', 'روبوت آلي', 'robots']) {
      expect(gradeQuestion(question, { kind: 'SHORT', text }).correct).toBe(false);
    }
    expect(normalizeAnswer('مدرسة')).toBe(normalizeAnswer('مدرسه'));
    expect(normalizeAnswer('أحمد')).toBe(normalizeAnswer('احمد'));
    expect(normalizeAnswer('٣ سيارات')).toBe('3 سيارات');
  });

  it('a quiz: points, percent and the pass mark', () => {
    const quiz = {
      passPercent: 60,
      maxAttempts: null,
      questions: [
        { ...q({ kind: 'SINGLE', options: opts('a', 'b'), correct: 'a' }, 3), id: 'q1' },
        { ...q({ kind: 'SHORT', accepted: ['5'] }, 2), id: 'q2' },
      ],
    };
    expect(gradeQuiz(quiz, { q1: { kind: 'SINGLE', optionId: 'a' } })).toMatchObject({
      score: 3,
      maxScore: 5,
      percent: 60,
      passed: true,
    });
    expect(gradeQuiz(quiz, { q2: { kind: 'SHORT', text: '٥' } })).toMatchObject({
      score: 2,
      percent: 40,
      passed: false,
    });
    // an answer of the wrong kind never counts
    expect(gradeQuiz(quiz, { q1: { kind: 'SHORT', text: 'a' } }).score).toBe(0);
  });
});
