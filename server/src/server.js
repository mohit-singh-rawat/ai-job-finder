// TODO: Start the server.
import app from './app.js';
import { env } from './config/env.js';
import { connectDB } from './config/database.js';
import { startScheduler } from './scheduler/scheduler.js';

await connectDB();
app.listen(env.PORT, () => console.log(`API listening on :${env.PORT}`));
if (env.RUN_SCHEDULER === 'true') startScheduler();