/**
 * Runs before every test file. Points the service at the TEST database and refuses
 * to run against anything else, so the suite can never wipe development data.
 */
import { config } from 'dotenv';
import { join } from 'node:path';

config({ path: join(__dirname, '..', '.env') });

const testUrl = process.env.TEST_DATABASE_URL;
if (!testUrl || !new URL(testUrl).pathname.endsWith('_test')) {
  throw new Error('TEST_DATABASE_URL must point to a database whose name ends with "_test".');
}
process.env.DATABASE_URL = testUrl;
process.env.NODE_ENV = 'test';
process.env.LOG_LEVEL = 'error';
// the tests drive the sender and the reminders by hand; no broker
process.env.BACKGROUND_JOBS = 'false';
delete process.env.RABBITMQ_URL;
