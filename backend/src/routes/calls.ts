import { Router, Response } from 'express';
import mongoose from 'mongoose';
import { authMiddleware, AuthRequest } from '../middleware/auth';
import { User } from '../models/User';
import { Call } from '../models/Call';

const router = Router();

// POST /calls - Start a call
router.post('/', authMiddleware, async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const { listener_id } = req.body;
    const caller = await User.findById(req.user!._id);
    if (!caller) {
      res.status(404).json({ error: 'Caller not found' });
      return;
    }

    // Check caller balance (must have at least ₹1 to start minute 1)
    if (caller.balance < 1) {
      res.status(400).json({
        error: 'Insufficient wallet balance to place a call. Please top up your wallet.',
        balance: caller.balance
      });
      return;
    }

    // Find listener
    let listener = null;
    if (listener_id && mongoose.Types.ObjectId.isValid(listener_id)) {
      listener = await User.findById(listener_id);
    }
    if (!listener) {
      listener = await User.findOne({ role: 'LISTENER' });
    }
    if (!listener) {
      res.status(404).json({ error: 'No available listener found' });
      return;
    }

    // Debit ₹1 immediately for Minute 1
    caller.balance -= 1;
    await caller.save();

    // Create call document
    const now = new Date();
    const call = await Call.create({
      callerId: caller._id,
      listenerId: listener._id,
      status: 'CONNECTED',
      startedAt: now,
      billedMinutes: 1,
      ratePerMinute: 1,
      lastHeartbeatAt: now
    });

    res.json({
      id: call._id.toString(),
      caller_id: caller._id.toString(),
      listener_id: listener._id.toString(),
      listener_name: listener.name,
      status: 'CONNECTED',
      started_at: call.startedAt,
      current_minute: 1,
      billed_minutes: 1,
      balance: caller.balance
    });
  } catch (error) {
    res.status(500).json({ error: 'Failed to start call' });
  }
});

// POST /calls/:id/heartbeat - Periodic call heartbeat
router.post('/:id/heartbeat', authMiddleware, async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const id = String(req.params.id);
    if (!mongoose.Types.ObjectId.isValid(id)) {
      res.status(400).json({ error: 'Invalid call ID format' });
      return;
    }

    const call = await Call.findById(id);
    if (!call) {
      res.status(404).json({ error: 'Call session not found' });
      return;
    }

    const caller = await User.findById(call.callerId);
    if (!caller) {
      res.status(404).json({ error: 'Caller user not found' });
      return;
    }

    // If call is already ended, return final state
    if (call.status !== 'CONNECTED') {
      const elapsed = call.endedAt
        ? Math.max(0, Math.floor((call.endedAt.getTime() - call.startedAt.getTime()) / 1000))
        : Math.max(0, Math.floor((Date.now() - call.startedAt.getTime()) / 1000));

      res.json({
        id: call._id.toString(),
        status: call.status,
        elapsed_seconds: elapsed,
        current_minute: call.billedMinutes,
        billed_minutes: call.billedMinutes,
        balance: caller.balance,
        message: call.status === 'ENDED_ZERO_BALANCE' ? 'Call ended due to zero balance' : 'Call ended'
      });
      return;
    }

    const now = Date.now();
    const elapsedSeconds = Math.max(0, Math.floor((now - call.startedAt.getTime()) / 1000));
    const minuteBucket = Math.floor(elapsedSeconds / 60) + 1;

    // Check if entered a new minute bucket
    if (minuteBucket > call.billedMinutes) {
      // Need to bill for new minute
      if (caller.balance >= 1) {
        // Debit ₹1 for new minute
        caller.balance -= 1;
        await caller.save();

        call.billedMinutes = minuteBucket;
        call.lastHeartbeatAt = new Date(now);
        await call.save();

        res.json({
          id: call._id.toString(),
          status: 'CONNECTED',
          elapsed_seconds: elapsedSeconds,
          current_minute: minuteBucket,
          billed_minutes: minuteBucket,
          balance: caller.balance
        });
        return;
      } else {
        // Balance is 0! Cannot start new minute -> Auto-end call
        call.status = 'ENDED_ZERO_BALANCE';
        call.endedAt = new Date(now);
        call.lastHeartbeatAt = new Date(now);
        await call.save();

        res.json({
          id: call._id.toString(),
          status: 'ENDED_ZERO_BALANCE',
          elapsed_seconds: elapsedSeconds,
          current_minute: minuteBucket,
          billed_minutes: call.billedMinutes,
          balance: caller.balance,
          message: 'Call auto-ended due to zero wallet balance'
        });
        return;
      }
    }

    // Same minute bucket -> No charge (Idempotent heartbeat)
    call.lastHeartbeatAt = new Date(now);
    await call.save();

    res.json({
      id: call._id.toString(),
      status: 'CONNECTED',
      elapsed_seconds: elapsedSeconds,
      current_minute: minuteBucket,
      billed_minutes: call.billedMinutes,
      balance: caller.balance
    });
  } catch (error) {
    res.status(500).json({ error: 'Failed to process heartbeat' });
  }
});

// POST /calls/:id/end - End a call manually
router.post('/:id/end', authMiddleware, async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const id = String(req.params.id);
    if (!mongoose.Types.ObjectId.isValid(id)) {
      res.status(400).json({ error: 'Invalid call ID format' });
      return;
    }

    const call = await Call.findById(id);
    if (!call) {
      res.status(404).json({ error: 'Call session not found' });
      return;
    }

    const caller = await User.findById(call.callerId);

    if (call.status === 'CONNECTED') {
      const now = new Date();
      call.status = 'ENDED';
      call.endedAt = now;
      await call.save();
    }

    const elapsedSeconds = Math.max(
      0,
      Math.floor(((call.endedAt || new Date()).getTime() - call.startedAt.getTime()) / 1000)
    );

    res.json({
      id: call._id.toString(),
      status: call.status,
      elapsed_seconds: elapsedSeconds,
      total_billed: call.billedMinutes,
      balance: caller ? caller.balance : 0
    });
  } catch (error) {
    res.status(500).json({ error: 'Failed to end call' });
  }
});

// GET /calls/:id - Get call details
router.get('/:id', authMiddleware, async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const id = String(req.params.id);
    if (!mongoose.Types.ObjectId.isValid(id)) {
      res.status(400).json({ error: 'Invalid call ID format' });
      return;
    }

    const call = await Call.findById(id);
    if (!call) {
      res.status(404).json({ error: 'Call not found' });
      return;
    }

    const caller = await User.findById(call.callerId);
    const elapsedSeconds = Math.max(
      0,
      Math.floor(((call.endedAt || new Date()).getTime() - call.startedAt.getTime()) / 1000)
    );

    res.json({
      id: call._id.toString(),
      status: call.status,
      elapsed_seconds: elapsedSeconds,
      current_minute: call.billedMinutes,
      billed_minutes: call.billedMinutes,
      balance: caller ? caller.balance : 0
    });
  } catch (error) {
    res.status(500).json({ error: 'Failed to get call details' });
  }
});

export default router;
