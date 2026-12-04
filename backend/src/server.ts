import mongoose from 'mongoose';
import dotenv from 'dotenv';
import { createApp } from './app';
import { seedDatabase } from './models/dbSeed';

dotenv.config();

const PORT = process.env.PORT || 3000;
const MONGO_URI = process.env.MONGO_URI || 'mongodb://127.0.0.1:27017/pulse_db';

const startServer = async () => {
  try {
    console.log('Connecting to MongoDB at:', MONGO_URI);
    await mongoose.connect(MONGO_URI);
    console.log('MongoDB connected successfully.');

    await seedDatabase();

    const app = createApp();
    app.listen(PORT, () => {
      console.log(`Pulse Backend Server is running on http://localhost:${PORT}`);
    });
  } catch (error) {
    console.error('Error starting server:', error);
    process.exit(1);
  }
};

startServer();
