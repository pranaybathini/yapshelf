import { z } from 'zod';
import { promptSchema } from '../model';
import type { StudioData } from '../studio';

const id = z.string().min(1).max(260);
const title = z.string().trim().min(1).max(500);
const at = z.number().int().nonnegative();
export const studioSchema: z.ZodType<StudioData> = z.object({
  branches: z.array(
    z.object({
      id,
      conversationId: id,
      messageId: id,
      title,
      at,
      turns: z.array(z.object({ role: z.enum(['assistant', 'user']), content: z.string().min(1) })).min(1),
    }),
  ),
  workflows: z.array(z.object({ id, title, steps: z.array(id).min(1) })),
  history: z.array(z.object({ id, at, promptId: id, snapshot: promptSchema })),
});
