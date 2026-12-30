import { createApp } from './app.js';
import { loadConfig } from './config.js';

const config = loadConfig();
const { app } = await createApp(config);
app.listen(config.port, () => {
  console.log(`Other People's Tuesdays: http://localhost:${config.port}`);
  if (!config.adminPassword) console.log('ADMIN_PASSWORD is not set, so /admin is locked.');
});
