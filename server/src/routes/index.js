import { Router } from 'express';
import authRoutes from './auth.routes.js';
import bookingRoutes from './booking.routes.js';
import lrRoutes from './lr.routes.js';
import masterRoutes from './master.routes.js';
import settingRoutes from './setting.routes.js';
import reportRoutes from './report.routes.js';
import notificationRoutes from './notification.routes.js';
import auditRoutes from './audit.routes.js';
import companyRoutes from './company.routes.js';
import userRoutes from './user.routes.js';
import containerRegisterRoutes from './containerRegister.routes.js';
import inquiryRoutes from './inquiry.routes.js';
import purchaseRoutes from './purchase.routes.js';
import routeRoutes from './route.routes.js';
import { ApiResponse } from '../utils/apiResponse.js';

const apiRouter = Router();

// Health check endpoint
apiRouter.get('/health', (req, res) => {
  return ApiResponse.success(
    res,
    {
      service: 'Goyam Logistics API',
      status: 'HEALTHY',
      uptime: process.uptime(),
      timestamp: new Date().toISOString(),
    },
    'Server is healthy and responsive'
  );
});

// Mount Sub-routers
apiRouter.use('/auth', authRoutes);
apiRouter.use('/users', userRoutes);
apiRouter.use('/companies', companyRoutes);
apiRouter.use('/inquiries', inquiryRoutes);
apiRouter.use('/bookings', bookingRoutes);
apiRouter.use('/purchases', purchaseRoutes);
apiRouter.use('/routes', routeRoutes);
apiRouter.use('/lrs', lrRoutes);
apiRouter.use('/container-register', containerRegisterRoutes);
apiRouter.use('/masters', masterRoutes);
apiRouter.use('/settings', settingRoutes);
apiRouter.use('/reports', reportRoutes);
apiRouter.use('/notifications', notificationRoutes);
apiRouter.use('/audits', auditRoutes);

export default apiRouter;
