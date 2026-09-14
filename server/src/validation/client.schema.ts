import { z } from 'zod';

export const clientIdHeaderSchema = z
  .string()
  .uuid({ message: 'X-Client-ID header must be a valid UUIDv4.' });

export const clientStatsQuerySchema = z.object({
  clientId: z.string().uuid().optional(),
});
