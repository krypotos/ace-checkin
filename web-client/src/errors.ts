import { ApiError } from './api/client';
import { t } from './strings';

/** Turn an API failure into a Greek message for staff. */
export function errorMessage(error: unknown): string {
  if (error instanceof ApiError) {
    if (error.status === 0) return t.errors.network;
    if (error.status === 404) return t.errors.notFound;
    if (error.status === 422) return t.errors.invalid;
  }
  return t.errors.generic;
}
