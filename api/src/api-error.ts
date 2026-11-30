import { HttpException } from '@nestjs/common';

/**
 * An error reply the web can show as is: `code` is stable for code to branch on,
 * `message` is Thai text for the screen.
 */
export class ApiError extends HttpException {
  constructor(status: number, code: string, message: string) {
    super({ code, message }, status);
  }
}
