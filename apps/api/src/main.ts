import { Logger } from '@nestjs/common';
import { createApp } from './app.factory.js';
import { loadConfig } from './config/config.js';

const config = loadConfig();
const app = await createApp(config);
await app.listen(config.PORT);
new Logger('Bootstrap').log(`Smart Bakery API on http://localhost:${config.PORT}/api/v1 (health: /api/v1/health)`);
