import { z } from 'zod';

export const MAX_PILOT_ADULTS = 8;

export const pilotPlaceIdSchema = z
  .string()
  .regex(/^[A-Za-z0-9][A-Za-z0-9_-]{0,127}$/)
  .refine((value) => !/\s/.test(value));

const localTimeSchema = z
  .string()
  .length(5)
  .regex(/^(?:[01][0-9]|2[0-3]):[0-5][0-9]$/);
export const pilotOpeningWindowSchema = z
  .strictObject({
    date: z.iso.date(),
    start_time: localTimeSchema,
    end_time: localTimeSchema,
  })
  .refine(({ start_time, end_time }) => start_time < end_time, { path: ['end_time'] });

export const pilotInputSchema = pilotOpeningWindowSchema.safeExtend({
  adult_count: z.int().min(1).max(MAX_PILOT_ADULTS),
  budget_toman: z
    .string()
    .min(1)
    .refine((value) => !/[^0-9]/.test(value)),
  place_id: pilotPlaceIdSchema.optional(),
});

export type PilotInput = z.infer<typeof pilotInputSchema>;

export type PilotPlan = {
  place_id: string;
  title: string;
  source_url: string;
  starts_at: string;
  ends_at: string;
  adult_count: number;
  total_toman: string;
  verified_at: string;
};

export type PilotPlace = {
  id: string;
  title: string;
  source_url: string;
  verified_at: string;
  price_per_adult_toman: string;
};
