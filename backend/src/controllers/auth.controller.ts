import type { NextFunction, Request, Response } from 'express';
import type { AuthService } from '../services/auth.service.js';
import { loginSchema, signupSchema } from '../utils/auth.validators.js';
import { HttpError } from '../utils/errors.js';

export function createAuthController(authService: AuthService) {
  return {
    signup: async (req: Request, res: Response, next: NextFunction): Promise<void> => {
      try {
        const parsed = signupSchema.safeParse(req.body);
        if (!parsed.success) {
          res.status(400).json({
            error: 'Validation failed',
            details: parsed.error.flatten().fieldErrors,
          });
          return;
        }

        const result = await authService.signup(parsed.data);
        res.status(201).json(result);
      } catch (error) {
        next(error);
      }
    },

    login: async (req: Request, res: Response, next: NextFunction): Promise<void> => {
      try {
        const parsed = loginSchema.safeParse(req.body);
        if (!parsed.success) {
          res.status(400).json({
            error: 'Validation failed',
            details: parsed.error.flatten().fieldErrors,
          });
          return;
        }

        const result = await authService.login(parsed.data);
        res.status(200).json(result);
      } catch (error) {
        next(error);
      }
    },

    me: async (req: Request, res: Response, next: NextFunction): Promise<void> => {
      try {
        if (!req.user) {
          throw new HttpError(401, 'Authentication required.');
        }

        const user = await authService.getCurrentUser(req.user.id);
        res.status(200).json({ user });
      } catch (error) {
        next(error);
      }
    },
  };
}
