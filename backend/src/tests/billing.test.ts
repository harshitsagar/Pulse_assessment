import request from 'supertest';
import mongoose from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';
import { createApp } from '../app';
import { User } from '../models/User';
import { Call } from '../models/Call';
import { seedDatabase } from '../models/dbSeed';

let mongoServer: MongoMemoryServer;
const app = createApp();

beforeAll(async () => {
  mongoServer = await MongoMemoryServer.create();
  const uri = mongoServer.getUri();
  await mongoose.connect(uri);
  await seedDatabase();
});

afterAll(async () => {
  await mongoose.disconnect();
  await mongoServer.stop();
});

beforeEach(async () => {
  // Reset caller balance to 0 and remove calls before each test
  await User.updateOne({ phone: '+910000000001' }, { balance: 0 });
  await Call.deleteMany({});
});

describe('Pulse Call Billing Integration Tests', () => {
  const callerPhone = '+910000000001';

  // Helper to authenticate caller and get token
  const getAuthToken = async (): Promise<string> => {
    const res = await request(app)
      .post('/auth/otp/verify')
      .send({ phone: callerPhone, code: '123456' });
    return res.body.token;
  };

  test('1. Double heartbeat in the same minute results in only one charge', async () => {
    const token = await getAuthToken();

    // Top up wallet with ₹5
    await request(app)
      .post('/wallet/topups')
      .set('Authorization', `Bearer ${token}`)
      .send({ amount: 5 });

    // Verify balance is 5
    let walletRes = await request(app)
      .get('/wallet')
      .set('Authorization', `Bearer ${token}`);
    expect(walletRes.body.balance).toBe(5);

    // Get listener Asha
    const listenerRes = await request(app).get('/listeners');
    const ashaId = listenerRes.body[0].id;

    // Start call -> Minute 1 started -> debits ₹1 immediately -> balance becomes ₹4
    const startCallRes = await request(app)
      .post('/calls')
      .set('Authorization', `Bearer ${token}`)
      .send({ listener_id: ashaId });

    expect(startCallRes.status).toBe(200);
    expect(startCallRes.body.status).toBe('CONNECTED');
    expect(startCallRes.body.current_minute).toBe(1);
    expect(startCallRes.body.balance).toBe(4);

    const callId = startCallRes.body.id;

    // First Heartbeat in Minute 1 (e.g. 10s into call)
    const hb1 = await request(app)
      .post(`/calls/${callId}/heartbeat`)
      .set('Authorization', `Bearer ${token}`);

    expect(hb1.status).toBe(200);
    expect(hb1.body.status).toBe('CONNECTED');
    expect(hb1.body.billed_minutes).toBe(1);
    expect(hb1.body.balance).toBe(4);

    // Second Heartbeat in Minute 1 (e.g. 25s into call - double heartbeat)
    const hb2 = await request(app)
      .post(`/calls/${callId}/heartbeat`)
      .set('Authorization', `Bearer ${token}`);

    expect(hb2.status).toBe(200);
    expect(hb2.body.status).toBe('CONNECTED');
    expect(hb2.body.billed_minutes).toBe(1);
    expect(hb2.body.balance).toBe(4); // No extra debit! Still ₹4 balance

    // Verify caller balance in DB remains 4
    const callerUser = await User.findOne({ phone: callerPhone });
    expect(callerUser?.balance).toBe(4);
  });

  test('2. The call auto-ends at zero balance, with no extra debit', async () => {
    const token = await getAuthToken();

    // Top up wallet with exactly ₹2
    await request(app)
      .post('/wallet/topups')
      .set('Authorization', `Bearer ${token}`)
      .send({ amount: 2 });

    const listenerRes = await request(app).get('/listeners');
    const ashaId = listenerRes.body[0].id;

    // Start call -> Minute 1 debits ₹1 -> Balance = ₹1
    const startCallRes = await request(app)
      .post('/calls')
      .set('Authorization', `Bearer ${token}`)
      .send({ listener_id: ashaId });

    expect(startCallRes.body.balance).toBe(1);
    const callId = startCallRes.body.id;

    // Fast-forward call.startedAt to 65 seconds ago (Entering Minute 2)
    const sixtyFiveSecsAgo = new Date(Date.now() - 65 * 1000);
    await Call.findByIdAndUpdate(callId, { startedAt: sixtyFiveSecsAgo });

    // Heartbeat at 65s -> Minute 2 started -> debits ₹1 -> Balance = ₹0
    const hbMinute2 = await request(app)
      .post(`/calls/${callId}/heartbeat`)
      .set('Authorization', `Bearer ${token}`);

    expect(hbMinute2.body.status).toBe('CONNECTED');
    expect(hbMinute2.body.billed_minutes).toBe(2);
    expect(hbMinute2.body.balance).toBe(0);

    // Fast-forward call.startedAt to 125 seconds ago (Entering Minute 3)
    const hundredTwentyFiveSecsAgo = new Date(Date.now() - 125 * 1000);
    await Call.findByIdAndUpdate(callId, { startedAt: hundredTwentyFiveSecsAgo });

    // Heartbeat at 125s -> Attempt Minute 3 with ₹0 balance -> AUTO-END CALL!
    const hbMinute3 = await request(app)
      .post(`/calls/${callId}/heartbeat`)
      .set('Authorization', `Bearer ${token}`);

    expect(hbMinute3.body.status).toBe('ENDED_ZERO_BALANCE');
    expect(hbMinute3.body.balance).toBe(0); // Zero balance preserved, NO negative balance!

    // Subsequent heartbeat after auto-end returns ENDED_ZERO_BALANCE
    const hbAfterEnd = await request(app)
      .post(`/calls/${callId}/heartbeat`)
      .set('Authorization', `Bearer ${token}`);

    expect(hbAfterEnd.body.status).toBe('ENDED_ZERO_BALANCE');
    expect(hbAfterEnd.body.balance).toBe(0);

    // Verify call status in DB
    const finalCall = await Call.findById(callId);
    expect(finalCall?.status).toBe('ENDED_ZERO_BALANCE');

    // Verify caller balance in DB is strictly 0
    const finalCaller = await User.findOne({ phone: callerPhone });
    expect(finalCaller?.balance).toBe(0);
  });
});
