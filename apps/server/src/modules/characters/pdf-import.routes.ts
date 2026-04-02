// ---------------------------------------------------------------------------
// PDF Import routes — Milestone 2
// Endpoints under /api/v1/characters for PDF-based character import.
//
// POST   /characters/import-pdf
//   Accepts multipart/form-data with a "file" field (PDF binary) OR
//   application/json with a "text" field (pre-extracted text for testing).
//   Returns { jobId, status, message }
//
// GET    /characters/import-pdf/:jobId
//   Poll job status. Returns { job }
//
// POST   /characters/import-pdf/:jobId/confirm
//   Confirm import with optional field overrides. Returns character detail.
// ---------------------------------------------------------------------------

import type { FastifyInstance } from 'fastify';
import { NotFoundError, BadRequestError } from '../../utils/errors.js';
import * as pdfImportService from './pdf-import.service.js';
import { PDFParse } from 'pdf-parse';

interface JobIdParams {
  jobId: string;
}

/** Extract all text from a PDF buffer using pdf-parse v2. */
async function extractPdfText(buffer: Buffer): Promise<string> {
  const parser = new PDFParse({ data: buffer });
  await parser.load();
  const numPages: number = (parser.doc as { numPages: number }).numPages;
  let text = '';
  for (let i = 1; i <= numPages; i++) {
    try {
      const result = await parser.getText({ pageNumber: i });
      if (result?.text) text += result.text + '\n';
    } catch {
      // Skip pages that fail to parse
    }
  }
  await parser.destroy();
  return text;
}

export default async function pdfImportRoutes(app: FastifyInstance) {
  // All routes require authentication
  app.addHook('preHandler', app.authenticate);

  // ── POST /characters/import-pdf ────────────────────────────────────────────
  app.post('/import-pdf', async (request, reply) => {
    const userId = request.user.sub;

    let pdfText = '';
    let fileName = 'upload.pdf';

    const contentType = request.headers['content-type'] ?? '';

    if (contentType.includes('multipart/form-data')) {
      // Handle multipart upload
      // Note: @fastify/multipart must be registered in the app for this to work.
      // We cast to any here for compatibility across plugin versions.
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const multipart = request as any;
      if (typeof multipart.file !== 'function') {
        throw new BadRequestError(
          'Multipart file upload not available. Ensure @fastify/multipart is registered.',
        );
      }

      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const data: any = await multipart.file();
      if (!data) {
        throw new BadRequestError('No file field found in multipart body');
      }

      fileName = data.filename ?? 'upload.pdf';

      // Collect file buffer
      const chunks: Buffer[] = [];
      for await (const chunk of data.file) {
        chunks.push(chunk as Buffer);
      }
      const buffer = Buffer.concat(chunks);

      // Extract text from the PDF buffer using pdf-parse
      try {
        pdfText = await extractPdfText(buffer);
      } catch {
        // Fallback: treat buffer as raw UTF-8 text (handles text-only PDFs)
        pdfText = buffer.toString('utf8');
      }
    } else if (contentType.includes('application/json')) {
      // JSON body with pre-extracted text (useful for testing and future integrations)
      const body = request.body as { text?: string; fileName?: string };

      if (!body?.text) {
        throw new BadRequestError(
          'JSON body must include a "text" field with the extracted PDF content',
        );
      }

      pdfText = body.text;
      fileName = body.fileName ?? 'character.pdf';
    } else {
      throw new BadRequestError(
        'Unsupported content type. Use multipart/form-data (PDF upload) or application/json (pre-extracted text)',
      );
    }

    const job = await pdfImportService.createImportJob(userId, fileName, pdfText);

    return reply.status(202).send({
      jobId: job.jobId,
      status: job.status,
      message:
        job.status === 'done'
          ? `PDF parsed with ${Math.round((job.preview?.parseConfidence ?? 0) * 100)}% confidence`
          : job.status === 'failed'
          ? `Parse failed: ${job.error}`
          : 'Processing',
    });
  });

  // ── GET /characters/import-pdf/:jobId ──────────────────────────────────────
  app.get<{ Params: JobIdParams }>('/import-pdf/:jobId', async (request, reply) => {
    const userId = request.user.sub;
    const { jobId } = request.params;

    const job = pdfImportService.getImportJob(userId, jobId);
    if (!job) throw new NotFoundError('Import job not found');

    return reply.send({ job });
  });

  // ── POST /characters/import-pdf/:jobId/confirm ─────────────────────────────
  app.post<{
    Params: JobIdParams;
    Body: {
      name?: string;
      race?: string;
      background?: string;
      alignment?: string;
      className?: string;
      level?: number;
      hitPointsMax?: number;
      armorClass?: number;
      abilityScores?: {
        strength?: number;
        dexterity?: number;
        constitution?: number;
        intelligence?: number;
        wisdom?: number;
        charisma?: number;
      };
    };
  }>('/import-pdf/:jobId/confirm', async (request, reply) => {
    const userId = request.user.sub;
    const { jobId } = request.params;
    const overrides = request.body ?? {};

    try {
      const result = await pdfImportService.confirmImportJob(userId, jobId, overrides);
      return reply.status(201).send(result);
    } catch (err) {
      if (err instanceof Error) {
        if (err.message.includes('not found')) throw new NotFoundError(err.message);
        throw new BadRequestError(err.message);
      }
      throw err;
    }
  });
}
