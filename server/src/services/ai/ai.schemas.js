// TODO: Define AI request and response schemas.
import { z } from 'zod';
const list = z.array(z.string()).default([]);

export const resumeSchema = z.object({
  fullName: z.string().default(''),
  email: z.string().max(200).default(''),
  phone: z.string().max(40).default(''),
  professionalSummary: z.string().default(''),
  totalExperience: z.number().min(0).max(60),
  skills: z.object({ frontend: list, backend: list, database: list, tools: list }),
  projects: z.array(z.object({
    name: z.string(), description: z.string().default(''), technologies: list,
  })).default([]),
  education: z.array(z.any()).default([]),
  preferredRoles: list,
});

export const jobAiSchema = z.object({
  projectRelevance: z.number().min(0).max(100),
  explanation: z.string().min(1).max(2000),
  concerns: z.array(z.string()).max(10).default([]),
});