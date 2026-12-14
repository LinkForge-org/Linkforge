import {
  Catch,
  HttpException,
  HttpStatus,
  Logger,
  type ArgumentsHost,
  type ExceptionFilter,
} from '@nestjs/common';
import type { Response } from 'express';
import { ZodError } from 'zod';
import type { RequestWithId } from './request-id.middleware';

interface ErrorDetails {
  code?: string;
  message?: string;
  details?: unknown;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

function defaultErrorCode(status: number): string {
  switch (status) {
    case HttpStatus.BAD_REQUEST:
      return 'VALIDATION_ERROR';
    case HttpStatus.UNAUTHORIZED:
      return 'UNAUTHENTICATED';
    case HttpStatus.FORBIDDEN:
      return 'FORBIDDEN';
    case HttpStatus.NOT_FOUND:
      return 'NOT_FOUND';
    case HttpStatus.CONFLICT:
      return 'CONFLICT';
    case HttpStatus.TOO_MANY_REQUESTS:
      return 'RATE_LIMITED';
    default:
      return status >= 500 ? 'INTERNAL_ERROR' : 'REQUEST_FAILED';
  }
}

function readErrorDetails(value: unknown): ErrorDetails {
  if (!isRecord(value)) {
    return {};
  }

  return {
    code: typeof value.code === 'string' ? value.code : undefined,
    message: typeof value.message === 'string' ? value.message : undefined,
    details: value.details,
  };
}

@Catch()
export class ApiExceptionFilter implements ExceptionFilter {
  private readonly logger = new Logger(ApiExceptionFilter.name);

  catch(exception: unknown, host: ArgumentsHost): void {
    const context = host.switchToHttp();
    const request = context.getRequest<RequestWithId>();
    const response = context.getResponse<Response>();

    if (response.headersSent) {
      return;
    }

    const requestId = request.requestId ?? request.header('x-request-id') ?? undefined;
    let status = HttpStatus.INTERNAL_SERVER_ERROR;
    let code = 'INTERNAL_ERROR';
    let message = 'An unexpected error occurred';
    let details: unknown;

    if (exception instanceof ZodError) {
      status = HttpStatus.BAD_REQUEST;
      code = 'VALIDATION_ERROR';
      message = 'Request validation failed';
      details = exception.issues.map((issue) => ({
        path: issue.path.join('.') || 'request',
        message: issue.message,
      }));
    } else if (exception instanceof HttpException) {
      status = exception.getStatus();
      code = defaultErrorCode(status);
      message = exception.message || 'Request failed';

      const responseBody = exception.getResponse();
      const responseDetails = readErrorDetails(responseBody);

      if (responseDetails.code) {
        code = responseDetails.code;
      }

      if (responseDetails.message) {
        message = responseDetails.message;
      }

      if (responseDetails.details !== undefined) {
        details = responseDetails.details;
      }
    } else {
      const error = exception instanceof Error ? exception : new Error('unknown error');

      this.logger.error(
        JSON.stringify({
          event: 'api.request.failed',
          requestId,
          method: request.method,
          path: request.originalUrl,
          error: error.message,
        }),
        error.stack,
      );
    }

    response.setHeader('x-request-id', requestId ?? '');
    response.status(status).json({
      error: {
        code,
        message,
        ...(details === undefined ? {} : { details }),
        ...(requestId ? { requestId } : {}),
      },
    });
  }
}
