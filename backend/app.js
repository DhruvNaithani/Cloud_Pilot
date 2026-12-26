import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import morgan from 'morgan';
import dotenv from 'dotenv';

import healthRoutes from './routes/healthRoutes.js';
import authRoutes from './routes/authRoutes.js';
import hostRoutes from './routes/hostRoutes.js';
import vmRoutes from './routes/vmRoutes.js';
import tenantRoutes from './routes/tenantRoutes.js';
import eventRoutes from './routes/eventRoutes.js';
import settingsRoutes from './routes/settingsRoutes.js';
import { errorHandler, notFoundHandler } from './middleware/errorMiddleware.js';

dotenv.config();

const app = express();

app.use(helmet());

const allowedOrigins = (process.env.FRONTEND_URL || 'http://localhost:5173')
  .split(',')
  .map((o) => o.trim())
  .filter(Boolean);

app.use(
  cors({
    origin(origin, callback) {
      // Allow server-to-server / curl / health checks with no origin header
      if (!origin || allowedOrigins.includes(origin) || allowedOrigins.includes('*')) {
        return callback(null, true);
      }
      return callback(null, false);
    },
    credentials: true,
    methods: ['GET', 'POST', 'PATCH', 'PUT', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization'],
  })
);

app.use(express.json({ limit: '1mb' }));

if (process.env.NODE_ENV !== 'test') {
  app.use(morgan('dev'));
}

// Public mandatory health endpoint
app.use('/health', healthRoutes);

// Authenticated REST APIs
app.use('/api/auth', authRoutes);
app.use('/api/hosts', hostRoutes);
app.use('/api/vms', vmRoutes);
app.use('/api/tenants', tenantRoutes);
app.use('/api/events', eventRoutes);
app.use('/api/settings', settingsRoutes);

// Root metadata
app.get('/', (_req, res) => {
  res.json({
    service: 'CloudPilot API (NimbusLab Mini IaaS Console)',
    version: '1.0.0',
    health: '/health',
  });
});

app.use(notFoundHandler);
app.use(errorHandler);

export default app;
