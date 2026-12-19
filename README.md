# Año nuevo, libro nuevo · New year, new book

Tu gente te recomienda libros en secreto y tu estantería se abre a medianoche del 24, el 31 o en Reyes. Menos pantalla, más conocimiento. Español e inglés.

## Cómo funciona
1. Creas tu estantería (nombre + fecha de apertura) y compartes el enlace.
2. Cada persona deja un libro: título, autor, idioma, tipo y por qué. Opcionalmente crea un gafete para avisarte por WhatsApp (no revela el libro).
3. A medianoche (zona horaria de quien la creó) se abre: estantería 3D, "Elígeme uno" y lista descargable.

## Seguridad y privacidad
- Solo texto: sin imágenes, sin cuentas, sin subir archivos.
- Sellado en el servidor: antes de abrir, la API no devuelve títulos ni motivos, ni siquiera a la dueña.
- Token de dueña (se guarda su hash SHA-256), límites de tasa, validación de entradas, CSP estricta (`script-src 'self'`), render con `textContent`.
- Las estanterías se borran solas `RETENTION_DAYS` (90) días después de abrirse.

## Desarrollo
```bash
npm install
npm start          # http://localhost:3000
npm test
```
Requiere Node 22+ (usa `node:sqlite`). Variables en `.env.example`.

## Despliegue
La base de datos es un archivo SQLite: necesita **disco persistente** (Railway/Render con volumen en `/data`, o el `Dockerfile` incluido). En Vercel el disco es temporal: solo sirve para demos.

## API
`POST /api/shelves` · `GET /api/shelves/:code` · `POST /api/shelves/:code/books` · `DELETE /api/shelves/:code` · `DELETE /api/shelves/:code/books/:id` (solo la dueña, tras abrir).

Tipografías: Young Serif y Figtree (SIL OFL), autoalojadas. QR: qrcode-generator (MIT).
