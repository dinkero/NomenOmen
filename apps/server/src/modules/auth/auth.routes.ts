// ---------------------------------------------------------------------------
// Auth routes — Milestone 1
// ---------------------------------------------------------------------------

import type { FastifyInstance, FastifyRequest, FastifyReply } from 'fastify';
import { loginSchema, refreshSchema } from '@nomenomen/shared';

import * as authService from './auth.service.js';

// Route body types
interface LoginBody {
  email: string;
  password: string;
}

interface RefreshBody {
  refreshToken: string;
}

interface LogoutBody {
  refreshToken?: string;
}

export default async function authRoutes(app: FastifyInstance) {
  // ── POST /auth/login ───────────────────────────────────────────────────────
  // Rate limit: 5 attempts per 15 minutes per IP.
  // After the 5th failure the IP is locked out for the rest of the window.
  app.post<{ Body: LoginBody }>(
    '/login',
    {
      config: {
        rateLimit: {
          max: 5,
          timeWindow: '15 minutes',
          errorResponseBuilder: (_request: FastifyRequest, context: { ttl: number }) => ({
            statusCode: 429,
            error: 'Too Many Requests',
            message: `Too many login attempts. Try again in ${Math.ceil(context.ttl / 1000)} seconds.`,
          }),
        },
      },
    },
    async (request, reply) => {
      const body = loginSchema.parse(request.body);
      const result = await authService.login(app, body);
      return reply.send(result);
    },
  );

  // ── POST /auth/refresh ─────────────────────────────────────────────────────
  app.post<{ Body: RefreshBody }>('/refresh', async (request, reply) => {
    const body = refreshSchema.parse(request.body);
    const result = await authService.refresh(app, body);
    return reply.send(result);
  });

  // ── POST /auth/logout ──────────────────────────────────────────────────────
  app.post<{ Body: LogoutBody }>(
    '/logout',
    { preHandler: [app.authenticate] },
    async (request, reply) => {
      const userId = request.user.sub;
      const refreshToken = request.body?.refreshToken;
      await authService.logout(userId, refreshToken);
      return reply.status(204).send();
    },
  );

  // ── GET /auth/me ───────────────────────────────────────────────────────────
  app.get('/me', { preHandler: [app.authenticate] }, async (request, reply) => {
    const userId = request.user.sub;
    const result = await authService.getMe(userId);
    return reply.send(result);
  });
}
