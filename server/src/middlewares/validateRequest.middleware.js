import { ZodError } from 'zod';
import { ApiError } from '../utils/customError.js';
import { ERROR_CODES } from '../constants/errorCodes.js';

/**
 * Middleware factory to validate incoming request data (body, query, params)
 * using Zod schemas. Strips unknown fields and formats errors cleanly.
 *
 * @param {object|ZodSchema} schema Object containing { body?, query?, params? } or a direct Zod schema for body
 */
export const validateRequest = (schema) => {
  return async (req, res, next) => {
    try {
      // Direct Zod schema (defaults to body validation)
      if (schema && typeof schema.parseAsync === 'function') {
        req.body = await schema.parseAsync(req.body);
        return next();
      }

      // Multi-target schema: body, query, params
      if (schema.body && typeof schema.body.parseAsync === 'function') {
        req.body = await schema.body.parseAsync(req.body);
      }

      if (schema.query && typeof schema.query.parseAsync === 'function') {
        req.query = await schema.query.parseAsync(req.query);
      }

      if (schema.params && typeof schema.params.parseAsync === 'function') {
        req.params = await schema.params.parseAsync(req.params);
      }

      next();
    } catch (error) {
      if (error instanceof ZodError) {
        const formattedErrors = error.errors.map((issue) => {
          const field = issue.path.length > 0 ? issue.path.join('.') : 'payload';
          return {
            field,
            message: issue.message,
            code: issue.code,
          };
        });

        return next(
          ApiError.badRequest(
            'Validation failed for one or more fields.',
            ERROR_CODES.VALIDATION_ERROR,
            formattedErrors
          )
        );
      }

      next(error);
    }
  };
};

export default validateRequest;
