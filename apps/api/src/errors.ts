import type { FastifyError, FastifyReply, FastifyRequest } from 'fastify';

type Details = Record<string, unknown>;

// Per-field error codes; clients build their own text from code + params.
export type FieldCode =
  | 'REQUIRED'
  | 'NOT_ALLOWED' // unknown body field
  | 'NOT_TRIMMED' // blank, or leading/trailing spaces
  | 'TOO_LONG' // params.max: max length
  | 'TOO_SMALL' // params.min
  | 'TOO_LARGE' // params.max
  | 'INVALID_TYPE' // params.type: 'number', 'integer', 'string', ...
  | 'INVALID_FORMAT' // params.format: 'uri'
  | 'TOO_MANY_DECIMALS' // params.max: decimal places
  | 'MUST_NOT_BE_ZERO'
  | 'AMOUNT_TOO_LARGE' // price × qty doesn't fit the amount column
  | 'INVALID';

export interface FieldError {
  code: FieldCode;
  message: string;
  params?: Record<string, unknown>;
}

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

export function validationError(field: string, error: FieldError): AppError {
  return new AppError(400, 'VALIDATION_ERROR', `${field} ${error.message}`, {
    fields: { [field]: error },
  });
}

// Maps one Ajv error to a field error. Only the keywords our schemas use get their own code.
function ajvFieldError(v: {
  keyword: string;
  params: Record<string, unknown>;
  message?: string;
}): FieldError {
  const message = v.message ?? 'is invalid';
  const p = v.params;
  switch (v.keyword) {
    case 'required':
      return { code: 'REQUIRED', message: 'is required' };
    case 'additionalProperties':
      return { code: 'NOT_ALLOWED', message: 'is not allowed' };
    case 'minLength':
      // Every minLength in our schemas is 1, i.e. "not empty".
      return p.limit === 1
        ? { code: 'REQUIRED', message: 'is required' }
        : { code: 'INVALID', message };
    case 'maxLength':
      return { code: 'TOO_LONG', message, params: { max: p.limit } };
    case 'pattern':
      // The only pattern in our schemas is TRIMMED.
      return { code: 'NOT_TRIMMED', message: 'must not be blank or have leading/trailing spaces' };
    case 'minimum':
      return { code: 'TOO_SMALL', message, params: { min: p.limit } };
    case 'maximum':
      return { code: 'TOO_LARGE', message, params: { max: p.limit } };
    case 'type':
      return { code: 'INVALID_TYPE', message, params: { type: p.type } };
    case 'format':
      return { code: 'INVALID_FORMAT', message, params: { format: p.format } };
    default:
      return { code: 'INVALID', message };
  }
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
    const fields: Record<string, FieldError> = {};
    for (const v of err.validation) {
      const extra = v.params.additionalProperty as string | undefined;
      const missing = v.params.missingProperty as string | undefined;
      const field = extra ?? missing ?? (v.instancePath.slice(1).replaceAll('/', '.') || 'body');
      fields[field] ??= ajvFieldError(v);
    }
    const message = Object.entries(fields)
      .map(([field, e]) => `${field} ${e.message}`)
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
