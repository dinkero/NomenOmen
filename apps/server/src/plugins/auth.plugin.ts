// ---------------------------------------------------------------------------
// Auth plugin — JWT configuration & request.user decorator — Milestone 1
// ---------------------------------------------------------------------------

import fp from 'fastify-plugin';
import jwt from '@fastify/jwt';
import type { FastifyInstance, FastifyRequest, FastifyReply } from 'fastify';
import { env } from '../config/index.js';
import { UnauthorizedError } from '../utils/errors.js';

/** JWT payload structure for access tokens */
export interface JwtUser {
  sub: string; // userId
  email: string;
  username: string;
}

// Extend @fastify/jwt module to type the decoded token
declare module '@fastify/jwt' {
  interface FastifyJWT {
    payload: JwtUser;
    user: JwtUser;
  }
}

// Extend FastifyInstance to include authenticate
declare module 'fastify' {
  interface FastifyInstance {
    authenticate: (
      request: FastifyRequest,
      reply: FastifyReply,
    ) => Promise<void>;
  }
}

async function authPlugin(fastify: FastifyInstance) {
  const config = env();

  await fastify.register(jwt, {
    secret: config.JWT_SECRET,
    sign: {
      expiresIn: config.JWT_ACCESS_EXPIRY,
    },
  });

  /**
   * Decorator to protect routes. Usage:
   * `{ preHandler: [fastify.authenticate] }`
   */
  fastify.decorate(
    'authenticate',
    async function (request: FastifyRequest, _reply: FastifyReply) {
      try {
        await request.jwtVerify();
      } catch {
        throw new UnauthorizedError('Invalid or expired token');
      }
    },
  );
}

export default fp(authPlugin, {
  name: 'auth',
});
