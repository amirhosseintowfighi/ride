/** Errors with a stable machine code; the HTTP layer maps them to { error, message?, retryAfterS? }. */
export class AppError extends Error {
  constructor(
    public readonly statusCode: number,
    public readonly code: string,
    message?: string,
    public readonly retryAfterS?: number,
  ) {
    super(message ?? code);
    this.name = 'AppError';
  }
}

export const unauthorized = (code = 'unauthorized') => new AppError(401, code);
export const forbidden = (code = 'forbidden') => new AppError(403, code);
export const notFound = (code = 'not_found') => new AppError(404, code);
export const conflict = (code: string, message?: string) => new AppError(409, code, message);
export const rateLimited = (retryAfterS: number) =>
  new AppError(429, 'rate_limited', undefined, retryAfterS);
