import { createApp } from './app.js';
import { openDb, purgeExpired } from './db.js';

const port = Number(process.env.PORT) || 3000;
const retentionDays = Number(process.env.RETENTION_DAYS) || 90;
const db = openDb(process.env.DB_FILE || './data/estanteria.db');
const app = createApp({ db, trustProxy: process.env.TRUST_PROXY === '1' });

const purge = () => { const n = purgeExpired(db, Date.now(), retentionDays); if (n) console.log(`Se borraron ${n} estanterías vencidas`); };
purge();
const timer = setInterval(purge, 3_600_000);
timer.unref();

const server = app.listen(port, () => console.log(`Año nuevo, libro nuevo en http://localhost:${port}`));
const bye = () => server.close(() => { db.close(); process.exit(0); });
process.on('SIGTERM', bye);
process.on('SIGINT', bye);
