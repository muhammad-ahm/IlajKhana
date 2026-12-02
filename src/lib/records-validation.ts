import { z } from "zod";

export const BLOOD_GROUPS = ["", "A+", "A-", "B+", "B-", "AB+", "AB-", "O+", "O-"] as const;
export const RELATIONS = ["mother", "father", "spouse", "son", "daughter", "other"] as const;
export const REMINDER_KINDS = ["med", "test", "report", "visit"] as const;
export const SHARE_DURATIONS = ["h1", "h24", "d7"] as const;
export const CHANNELS = ["wa", "sms", "email"] as const;

export const familyMemberSchema = z.object({
  name: z.string().trim().min(2).max(80),
  relation: z.enum(RELATIONS),
});

export const emergencyCardSchema = z.object({
  bloodGroup: z.enum(BLOOD_GROUPS),
  allergies: z.array(z.string().trim().min(1).max(80)).max(30),
  currentMeds: z.string().trim().max(500),
  contactName: z.string().trim().max(100),
  contactPhone: z.string().trim().max(30),
});

export const reminderSchema = z.object({
  title: z.string().trim().min(2).max(200),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  time: z.union([z.literal(""), z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/)]),
  kind: z.enum(REMINDER_KINDS),
});

export const channelToggleSchema = z.object({
  channel: z.enum(CHANNELS),
  enabled: z.boolean(),
});

export const sharePassSchema = z.object({
  visitIds: z.array(z.string().uuid()).min(1).max(200),
  duration: z.enum(SHARE_DURATIONS),
});

export const passTokenSchema = z.string().regex(/^[A-Za-z0-9_-]{12,64}$/);
