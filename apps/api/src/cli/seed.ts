import { loadConfig } from '../config/config.js';
import { connect } from '../database/data-source.js';
import { seed } from '../database/seed/seed.js';

const ds = await connect(loadConfig());
try {
  const report = await seed(ds, loadConfig());
  const created = Object.entries(report.created).map(([k, v]) => `${k}: ${v}`);
  console.log(created.length ? `Seeded ${created.join(', ')}` : 'Seed data already present.');
  for (const note of report.notes) console.log(note);
} finally {
  await ds.destroy();
}
