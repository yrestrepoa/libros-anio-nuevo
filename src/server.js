import { createApp } from './app.js';
import { openDb } from './db.js';

const port = Number(process.env.PORT) || 3000;
const db = openDb(process.env.DB_FILE || './data/capsulas.db');
const app = createApp({ db, trustProxy: process.env.TRUST_PROXY === '1' });

const server = app.listen(port, () => console.log(`Cápsula de Año Nuevo en http://localhost:${port}`));
const bye = () => server.close(() => { db.close(); process.exit(0); });
process.on('SIGTERM', bye);
process.on('SIGINT', bye);
