import type { ApiFieldError } from './api';

// Builds the text for an API field error from its code and params, never from its message.
// Codes are listed in FieldCode, apps/api/src/errors.ts.
export function fieldMessage(label: string, error: ApiFieldError): string {
  const { max, min, type, format } = error.params ?? {};
  switch (error.code) {
    case 'REQUIRED':
      return requiredMessage(label);
    case 'NOT_ALLOWED':
      return `${label} can't be set here`;
    case 'NOT_TRIMMED':
      return `${label} can't be blank or start or end with spaces`;
    case 'TOO_LONG':
      return `${label} can be at most ${max} characters`;
    case 'TOO_SMALL':
      return `${label} can't be less than ${formatNumber(min)}`;
    case 'TOO_LARGE':
      return `${label} can't be more than ${formatNumber(max)}`;
    case 'INVALID_TYPE':
      return type === 'integer' ? `${label} must be a whole number` : `${label} must be a ${type}`;
    case 'INVALID_FORMAT':
      return format === 'uri'
        ? `${label} must be a full URL, like https://example.com/image.png`
        : `${label} is not in the right format`;
    case 'TOO_MANY_DECIMALS':
      return `${label} can have at most ${max} decimal places`;
    case 'MUST_NOT_BE_ZERO':
      return `${label} can't be 0`;
    case 'AMOUNT_TOO_LARGE':
      return `${label} is too large: the amount (price × quantity) can't be stored`;
    default:
      return `${label} is invalid`;
  }
}

export function requiredMessage(label: string): string {
  return `${label} is required`;
}

function formatNumber(value: unknown): string {
  return typeof value === 'number' ? value.toLocaleString() : String(value);
}
