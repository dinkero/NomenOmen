// ---------------------------------------------------------------------------
// Auth routes — Milestone 1
// ---------------------------------------------------------------------------

import type { FastifyInstance, FastifyRequest, FastifyReply } from 'fastify';
import { registerSchema, loginSchema, refreshSchema } from '@nomenomen/shared';

import * as authService from './auth.service.js';

// Route body types
interface RegisterBody {
  email: string;
  username: string;
  password: string;
}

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
  // ── POST /auth/register ────────────────────────────────────────────────────
  app.post<{ Body: RegisterBody }>(
    '/register',
    async (request, reply) => {
      const body = registerSchema.parse(request.body);
      const result = await authService.register(app, body);
      return reply.status(201).send(result);
    },
  );

  // ── POST /auth/login ───────────────────────────────────────────────────────
  app.post<{ Body: LoginBody }>(
    '/login',
    async (request, reply) => {
      const body = loginSchema.parse(request.body);
      const result = await authService.login(app, body);
      return reply.send(result);
    },
  );

  // ── POST /auth/refresh ─────────────────────────────────────────────────────
  app.post<{ Body: RefreshBody }>(
    '/refresh',
    async (request, reply) => {
      const body = refreshSchema.parse(request.body);
      const result = await authService.refresh(app, body);
      return reply.send(result);
    },
  );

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
  app.get(
    '/me',
    { preHandler: [app.authenticate] },
    async (request, reply) => {
      const userId = request.user.sub;
      const result = await authService.getMe(userId);
      return reply.send(result);
    },
  );
}
