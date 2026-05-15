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

/**
 * Load pdfjs-dist dynamically. It's a transitive dependency of pdf-parse v2.
 * We need it directly for form field / annotation extraction, which pdf-parse
 * v2's public API does not expose.
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
async function loadPdfjs(): Promise<any> {
  // Use createRequire to resolve the transitive dependency regardless of TS module resolution
  const { createRequire } = await import('module');
  const require = createRequire(import.meta.url);
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  return require('pdfjs-dist/legacy/build/pdf.mjs');
}

/**
 * Extract form field values from a D&D Beyond PDF using pdfjs-dist annotations.
 * D&D Beyond PDFs are AcroForm-based — the character data lives in form fields,
 * not in the raw text stream. Returns a map of fieldName → fieldValue.
 */
async function extractPdfFormFields(buffer: Buffer): Promise<Map<string, string>> {
  const pdfjsLib = await loadPdfjs();

  const loadingTask = pdfjsLib.getDocument({ data: new Uint8Array(buffer) });
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const doc: any = await loadingTask.promise;
  const fields = new Map<string, string>();

  for (let i = 1; i <= doc.numPages; i++) {
    try {
      const page = await doc.getPage(i);
      const annotations = await page.getAnnotations();
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      for (const ann of annotations as any[]) {
        if (ann.subtype === 'Widget' && ann.fieldName && ann.fieldValue != null) {
          const val = String(ann.fieldValue).trim();
          if (val && !fields.has(ann.fieldName)) {
            fields.set(ann.fieldName, val);
          }
        }
      }
    } catch {
      // Skip pages that fail to parse
    }
  }

  doc.destroy();
  return fields;
}

/**
 * Extract raw text from a PDF as a fallback for PDFs that don't use form fields.
 * Uses pdf-parse v2's getText() public API.
 */
async function extractPdfText(buffer: Buffer): Promise<string> {
  const parser = new PDFParse({ data: new Uint8Array(buffer) });
  try {
    const result = await parser.getText({ pageJoiner: '\n' });
    return result.text ?? '';
  } finally {
    await parser.destroy();
  }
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

      // ── HeroDiary JSON export ─────────────────────────────────────────
      const isJson = fileName.endsWith('.json') || data.mimetype?.includes('json');
      if (isJson) {
        try {
          const jsonContent = JSON.parse(buffer.toString('utf8'));
          const job = await pdfImportService.createImportJobFromHeroDiaryJson(userId, fileName, jsonContent);
          return reply.status(202).send({
            jobId: job.jobId,
            status: job.status,
            message:
              job.status === 'done'
                ? `JSON parsed with ${Math.round((job.preview?.parseConfidence ?? 0) * 100)}% confidence`
                : job.status === 'failed'
                ? `Parse failed: ${job.error}`
                : 'Processing',
          });
        } catch (parseErr) {
          throw new BadRequestError(`Invalid JSON file: ${parseErr instanceof Error ? parseErr.message : String(parseErr)}`);
        }
      }

      // Try form-field extraction first (D&D Beyond PDFs use AcroForm fields)
      let formFields: Map<string, string> | null = null;
      try {
        formFields = await extractPdfFormFields(buffer);
      } catch {
        // Not a valid PDF or no form fields — fall through to text
      }

      if (formFields && formFields.size > 0) {
        // Pass the raw form fields to the service for full extraction
        const job = await pdfImportService.createImportJobFromFields(userId, fileName, formFields);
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
      }

      // Fall back to raw text extraction for non-AcroForm PDFs
      try {
        pdfText = await extractPdfText(buffer);
      } catch {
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
