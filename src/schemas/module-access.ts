import { z } from 'zod';
import { APP_MODULES, MODULE_ACCESS_LEVEL } from '@/constants';

// The body of a module access change (T-13): one module and the level to set on it.
export const moduleAccessInputSchema = z.object({
  module: z.enum(APP_MODULES),
  level: z.enum([MODULE_ACCESS_LEVEL.view, MODULE_ACCESS_LEVEL.none]),
});

export type ModuleAccessInput = z.infer<typeof moduleAccessInputSchema>;
