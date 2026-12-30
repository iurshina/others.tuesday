import { openDatabase } from '../src/db.js';
import { loadConfig } from '../src/config.js';

openDatabase(loadConfig().dataDir).close();
console.log('Database is up to date.');
