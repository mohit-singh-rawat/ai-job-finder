import { connectDB } from './config/database.js';
import { startScheduler } from './scheduler/scheduler.js';
await connectDB();
startScheduler();