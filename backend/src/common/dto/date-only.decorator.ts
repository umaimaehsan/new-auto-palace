import { applyDecorators } from '@nestjs/common';
import { IsISO8601, Matches } from 'class-validator';

/** A calendar date written as YYYY-MM-DD (real dates only, so 2026-02-31 is rejected). */
export const IsDateOnly = () =>
  applyDecorators(
    Matches(/^\d{4}-\d{2}-\d{2}$/, { message: 'Date must be written as YYYY-MM-DD.' }),
    IsISO8601({ strict: true }, { message: 'Enter a real calendar date.' }),
  );
