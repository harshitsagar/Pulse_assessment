import { Router, Request, Response } from 'express';
import { User } from '../models/User';

const router = Router();

// GET /listeners
router.get('/', async (_req: Request, res: Response): Promise<void> => {
  try {
    const listeners = await User.find({ role: 'LISTENER' });
    res.json(
      listeners.map((l) => ({
        id: l._id.toString(),
        name: l.name,
        phone: l.phone,
        rate_per_minute: 1,
        status: 'AVAILABLE'
      }))
    );
  } catch (error) {
    res.status(500).json({ error: 'Failed to fetch listeners' });
  }
});

export default router;
