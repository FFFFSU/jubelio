import type { FastifyError, FastifyReply, FastifyRequest } from 'fastify';

type Details = Record<string, unknown>;

export class AppError extends Error {
  constructor(
    public readonly status: number,
    public readonly code: string,
    message: string,
    public readonly details?: Details,
  ) {
    super(message);
  }
}

export function validationError(field: string, message: string): AppError {
  return new AppError(400, 'VALIDATION_ERROR', `${field} ${message}`, {
    fields: { [field]: message },
  });
}

export function notFound(message: string): AppError {
  return new AppError(404, 'NOT_FOUND', message);
}

function errorBody(code: string, message: string, details?: Details) {
  return { error: details ? { code, message, details } : { code, message } };
}

export function errorHandler(err: FastifyError, req: FastifyRequest, reply: FastifyReply) {
  if (err instanceof AppError) {
    return reply.status(err.status).send(errorBody(err.code, err.message, err.details));
  }

  if (err.validation) {
    const fields: Record<string, string> = {};
    for (const v of err.validation) {
      const extra = v.params.additionalProperty as string | undefined;
      const missing = v.params.missingProperty as string | undefined;
      const field = extra ?? missing ?? (v.instancePath.slice(1).replaceAll('/', '.') || 'body');
      fields[field] ??= extra
        ? 'is not allowed'
        : missing
          ? 'is required'
          : v.keyword === 'pattern'
            ? 'must not be blank or have leading/trailing spaces'
            : (v.message ?? 'is invalid');
    }
    const message = Object.entries(fields)
      .map(([field, msg]) => `${field} ${msg}`)
      .join(', ');
    return reply.status(400).send(errorBody('VALIDATION_ERROR', message, { fields }));
  }

  // Fastify's own client errors (malformed JSON, wrong content type, body too large, ...)
  if (err.statusCode && err.statusCode < 500) {
    return reply.status(err.statusCode).send(errorBody('BAD_REQUEST', err.message));
  }

  req.log.error(err);
  return reply.status(500).send(errorBody('INTERNAL_ERROR', 'Something went wrong'));
}

export function notFoundHandler(req: FastifyRequest, reply: FastifyReply) {
  return reply.status(404).send(errorBody('NOT_FOUND', `Route ${req.method} ${req.url} not found`));
}
