import express, { Application } from 'express';
import cors from 'cors';
import authRoutes from './routes/auth';
import walletRoutes from './routes/wallet';
import listenerRoutes from './routes/listeners';
import callRoutes from './routes/calls';

export const createApp = (): Application => {
  const app: Application = express();

  app.use(cors());
  app.use(express.json());

  app.get('/', (_req, res) => {
    res.json({ status: 'ok', app: 'Pulse Audio Call Billing Service Backend API' });
  });

  app.use('/auth', authRoutes);
  app.use('/wallet', walletRoutes);
  app.use('/listeners', listenerRoutes);
  app.use('/calls', callRoutes);

  return app;
};
