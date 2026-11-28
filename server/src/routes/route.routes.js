import { Router } from 'express';
import { z } from 'zod';
import routeController from '../controllers/route.controller.js';
import { authenticate } from '../middlewares/auth.middleware.js';
import { validateRequest } from '../middlewares/validateRequest.middleware.js';

const router = Router();

const calculateRouteSchema = z
  .object({
    origin: z.string().trim().min(1, 'Origin location is required.'),
    destination: z.string().trim().min(1, 'Destination location is required.'),
    intermediates: z.array(z.string().trim()).optional().default([]),
  })
  .passthrough();

router.use(authenticate);
router.post('/calculate', validateRequest(calculateRouteSchema), routeController.calculateRoute);

export default router;

