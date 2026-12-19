import { createApp } from '../src/app.js';
import { openDb } from '../src/db.js';

// Vercel solo permite escribir en /tmp: esta base de datos es temporal (sirve para una demo, no para producción).
export default createApp({ db: openDb('/tmp/estanteria.db'), trustProxy: true });
