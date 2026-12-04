import { Router, Request, Response } from 'express';
import { Otp } from '../models/Otp';
import { User } from '../models/User';

const router = Router();

// POST /auth/otp/request
router.post('/otp/request', async (req: Request, res: Response): Promise<void> => {
  try {
    const { phone } = req.body;
    if (!phone || typeof phone !== 'string') {
      res.status(400).json({ error: 'Valid phone number is required' });
      return;
    }

    const cleanPhone = phone.trim();
    const mockCode = '123456';
    const expiresAt = new Date(Date.now() + 5 * 60 * 1000); // 5 minutes

    await Otp.deleteMany({ phone: cleanPhone });
    await Otp.create({ phone: cleanPhone, code: mockCode, expiresAt });

    res.json({
      success: true,
      message: 'OTP generated successfully (Mock SMS)',
      otp: mockCode
    });
  } catch (error) {
    res.status(500).json({ error: 'Failed to request OTP' });
  }
});

// POST /auth/otp/verify
router.post('/otp/verify', async (req: Request, res: Response): Promise<void> => {
  try {
    const { phone, code } = req.body;
    if (!phone || !code) {
      res.status(400).json({ error: 'Phone and code are required' });
      return;
    }

    const cleanPhone = phone.trim();
    const cleanCode = String(code).trim();

    // Verify OTP in DB or allow dev fallback "123456"
    const validOtp = await Otp.findOne({ phone: cleanPhone, code: cleanCode });
    if (!validOtp && cleanCode !== '123456') {
      res.status(400).json({ error: 'Invalid or expired OTP code' });
      return;
    }

    // Find user or create if new
    let user = await User.findOne({ phone: cleanPhone });
    if (!user) {
      user = await User.create({
        phone: cleanPhone,
        name: cleanPhone === '+910000000001' ? 'Default Caller' : 'Caller ' + cleanPhone.slice(-4),
        balance: 0,
        role: 'CALLER'
      });
    }

    // Generate token
    const token = `token_${user._id}_${Date.now()}`;
    user.token = token;
    await user.save();

    await Otp.deleteMany({ phone: cleanPhone });

    res.json({
      success: true,
      token,
      user: {
        id: user._id.toString(),
        phone: user.phone,
        name: user.name,
        balance: user.balance,
        role: user.role
      }
    });
  } catch (error) {
    res.status(500).json({ error: 'Failed to verify OTP' });
  }
});

export default router;
