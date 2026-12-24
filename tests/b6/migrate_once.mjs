// One migration run in its own process, so a test can kill it or race two of them.
import {migrate} from '../../scripts/app/schema.mjs';
import {B3, Client} from './lib.mjs';

const client = new Client({host: '127.0.0.1', port: Number(process.env.TRIAL_DB_PORT), user: 'b3',
  database: 'b3_test', password: process.env.TRIAL_DB_PASSWORD});
await client.connect();
try {
  console.log(JSON.stringify(await migrate(client, B3)));
} finally {
  await client.end();
}
