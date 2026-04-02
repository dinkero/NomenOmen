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
 * Extract form field values from a D&D Beyond PDF using pdfjs-dist annotations.
 * D&D Beyond PDFs are AcroForm-based — the character data lives in form fields,
 * not in the raw text stream. Returns a map of fieldName → fieldValue.
 */
async function extractPdfFormFields(buffer: Buffer): Promise<Map<string, string>> {
  const parser = new PDFParse({ data: buffer });
  await parser.load();
  const doc = parser.doc as { numPages: number; getPage: (n: number) => Promise<{ getAnnotations: () => Promise<Array<{ subtype: string; fieldName?: string; fieldValue?: string }>> }> };
  const fields = new Map<string, string>();

  for (let i = 1; i <= doc.numPages; i++) {
    try {
      const page = await doc.getPage(i);
      const annotations = await page.getAnnotations();
      for (const ann of annotations) {
        if (ann.subtype === 'Widget' && ann.fieldName && ann.fieldValue?.trim()) {
          // Only keep the first occurrence (page 1 has primary values)
          if (!fields.has(ann.fieldName)) {
            fields.set(ann.fieldName, ann.fieldValue.trim());
          }
        }
      }
    } catch {
      // Skip pages that fail to parse
    }
  }

  await parser.destroy();
  return fields;
}

/**
 * Also extract raw text as a fallback for PDFs that don't use form fields.
 */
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

      // Try form-field extraction first (D&D Beyond PDFs use AcroForm fields)
      let formFields: Map<string, string> | null = null;
      try {
        formFields = await extractPdfFormFields(buffer);
      } catch {
        // Not a valid PDF or no form fields — fall through to text
      }

      if (formFields && formFields.size > 0) {
        // Build a synthetic text representation from form fields for the parser
        // This converts field names to the patterns the regex parser expects
        const lines: string[] = [];
        if (formFields.has('CharacterName')) lines.push(`Character Name: ${formFields.get('CharacterName')}`);
        if (formFields.has('RACE'))          lines.push(`Race: ${formFields.get('RACE')}`);
        if (formFields.has('BACKGROUND'))    lines.push(`Background: ${formFields.get('BACKGROUND')}`);
        if (formFields.has('CLASS  LEVEL'))  lines.push(`Class: ${formFields.get('CLASS  LEVEL')}`);
        if (formFields.has('EXPERIENCE POINTS')) lines.push(`Experience Points: ${formFields.get('EXPERIENCE POINTS')}`);
        if (formFields.has('STR'))           lines.push(`Strength: ${formFields.get('STR')}`);
        if (formFields.has('DEX'))           lines.push(`Dexterity: ${formFields.get('DEX')}`);
        if (formFields.has('CON'))           lines.push(`Constitution: ${formFields.get('CON')}`);
        if (formFields.has('INT'))           lines.push(`Intelligence: ${formFields.get('INT')}`);
        if (formFields.has('WIS'))           lines.push(`Wisdom: ${formFields.get('WIS')}`);
        if (formFields.has('CHA'))           lines.push(`Charisma: ${formFields.get('CHA')}`);
        if (formFields.has('AC'))            lines.push(`Armor Class: ${formFields.get('AC')}`);
        if (formFields.has('MaxHP'))         lines.push(`Hit Points Maximum: ${formFields.get('MaxHP')}`);
        if (formFields.has('Speed'))         lines.push(`Speed: ${formFields.get('Speed')}`);
        if (formFields.has('ProfBonus'))     lines.push(`Proficiency Bonus: ${formFields.get('ProfBonus')}`);
        if (formFields.has('Init'))          lines.push(`Initiative: ${formFields.get('Init')}`);
        // Alignment from page 4 fields
        for (const [k, v] of formFields) {
          if (k.toLowerCase().includes('alignment') && v) lines.push(`Alignment: ${v}`);
        }
        pdfText = lines.join('\n');
      } else {
        // Fall back to raw text extraction
        try {
          pdfText = await extractPdfText(buffer);
        } catch {
          pdfText = buffer.toString('utf8');
        }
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
