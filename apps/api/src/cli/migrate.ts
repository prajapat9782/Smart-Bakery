// npm run db:migrate            apply pending migrations
// npm run db:migrate -- show    list applied / pending
// npm run db:migrate -- revert  undo the last migration
import { loadConfig } from '../config/config.js';
import { connect } from '../database/data-source.js';

const command = process.argv[2] ?? 'run';
const ds = await connect(loadConfig());
try {
  if (command === 'run') {
    const done = await ds.runMigrations();
    console.log(done.length ? `Applied: ${done.map((m) => m.name).join(', ')}` : 'Database is up to date.');
  } else if (command === 'revert') {
    await ds.undoLastMigration();
    console.log('Reverted the last migration.');
  } else if (command === 'show') {
    const pending = await ds.showMigrations();
    console.log(pending ? 'There are pending migrations.' : 'No pending migrations.');
  } else {
    throw new Error(`Unknown command "${command}" (use run | show | revert)`);
  }
} finally {
  await ds.destroy();
}
