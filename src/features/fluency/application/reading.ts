import { z } from 'zod';

export const readingGrant = z
  .strictObject({
    state: z.literal('reading'),
    kind: z.literal('ENGLISH_FLUENCY'),
    sessionId: z.uuid(),
    expires_at: z.iso.datetime(),
    child: z.uuid(),
    placement: z.uuid(),
    version: z.int().positive(),
    chapter: z.string(),
    goal: z.string(),
    mode: z.enum(['sentence', 'story', 'rhyme', 'dialogue', 'repeat', 'sound']),
    units: z
      .array(
        z.strictObject({ text: z.string().min(1).max(300), turn: z.enum(['child', 'partner', 'direction']) }),
      )
      .min(1)
      .max(64),
    narration: z
      .strictObject({
        base64: z.base64().min(4).max(1398104),
        durationMs: z.int().positive().max(120000),
        cues: z.array(z.tuple([z.int().nonnegative(), z.int().positive()])),
      })
      .nullable(),
  })
  .refine(({ units, narration }) => {
    if (
      !units.some((u) => u.turn === 'child' && u.text.trim()) ||
      units.some((u) => u.turn !== 'direction' && !u.text.trim())
    )
      return false;
    if (!narration) return true;
    return (
      narration.cues.length === units.length &&
      narration.cues.every(
        ([start, end], i, cues) =>
          start < end && end <= narration.durationMs && (!i || start >= cues[i - 1][1]),
      )
    );
  });

export type ReadingGrant = z.infer<typeof readingGrant>;
export const summarySchema = z.strictObject({
  attempt: z.uuid(),
  version: z.int().positive(),
  reached: z.int().positive().max(64),
  practice: z.boolean(),
  durationMs: z.int().nonnegative().max(900000),
  endedAt: z.iso.datetime(),
  rules: z.literal('guided-1'),
});
export type ReadingSummary = z.infer<typeof summarySchema>;
export type ReadingIdentity = {
  authUserId: string;
  contextId: string | null;
  schoolId: number;
  child: string;
};
