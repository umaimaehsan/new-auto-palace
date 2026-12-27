import { ArgumentsHost, Catch, ExceptionFilter, HttpException, HttpStatus, Logger } from '@nestjs/common';
import { Request, Response } from 'express';
import { QueryFailedError } from 'typeorm';

/**
 * One consistent error envelope for every failure (Requirements 4.B "consistent API error responses"):
 * { statusCode, error, message, details?, code?, path, timestamp }
 */
@Catch()
export class AllExceptionsFilter implements ExceptionFilter {
  private readonly logger = new Logger('Exceptions');

  catch(exception: unknown, host: ArgumentsHost) {
    const ctx = host.switchToHttp();
    const res = ctx.getResponse<Response>();
    const req = ctx.getRequest<Request>();

    let status = HttpStatus.INTERNAL_SERVER_ERROR;
    let message: string = 'Something went wrong on the server. Please try again.';
    let details: string[] | undefined;
    let code: string | undefined;

    if (exception instanceof HttpException) {
      status = exception.getStatus();
      const body = exception.getResponse();
      if (typeof body === 'string') message = body;
      else {
        const b = body as Record<string, any>;
        code = b.code;
        if (Array.isArray(b.message)) {
          message = 'Validation failed. Please correct the highlighted fields.';
          details = b.message;
        } else message = b.message ?? exception.message;
      }
    } else if (exception instanceof QueryFailedError) {
      const pg = exception as QueryFailedError & { code?: string; detail?: string };
      if (pg.code === '23505') {
        status = HttpStatus.CONFLICT;
        message = 'A record with the same unique value already exists.';
      } else if (pg.code === '23503') {
        status = HttpStatus.CONFLICT;
        message = 'This record is referenced by other data and cannot be changed this way.';
      } else if (pg.code === '22P02') {
        status = HttpStatus.BAD_REQUEST;
        message = 'One of the supplied identifiers is malformed.';
      } else this.logger.error(`DB error ${pg.code}: ${pg.message}`);
    } else {
      this.logger.error((exception as Error)?.stack ?? String(exception));
    }

    res.status(status).json({
      statusCode: status,
      error: HttpStatus[status] ?? 'Error',
      message,
      ...(details ? { details } : {}),
      ...(code ? { code } : {}),
      path: req.originalUrl?.split('?')[0],
      timestamp: new Date().toISOString(),
    });
  }
}
