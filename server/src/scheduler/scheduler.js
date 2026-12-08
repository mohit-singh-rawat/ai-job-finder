// TODO: Configure scheduled jobs.
import cron from 'node-cron';
import { env } from '../config/env.js';
import { User } from '../models/index.js';
import { runDailySearch } from '../jobs/dailyJobSearch.js';

export function startScheduler() {
  if (env.DAILY_SEARCH_ENABLED !== 'true') return console.log('Scheduler disabled');
  if (!cron.validate(env.DAILY_SEARCH_CRON)) return console.error('Invalid DAILY_SEARCH_CRON');
  cron.schedule(env.DAILY_SEARCH_CRON, async () => {
    try {
      if (!(await User.exists({ isActive: true, 'settings.search.enabled': { $ne: false } }))) return;
      console.log('Daily search result:', await runDailySearch({ trigger: 'scheduled' }));
    } catch (e) { console.error('Daily search failed:', e.message); }
  }, { timezone: env.APP_TIMEZONE });
  console.log(`Scheduler: "${env.DAILY_SEARCH_CRON}" (${env.APP_TIMEZONE})`);
}