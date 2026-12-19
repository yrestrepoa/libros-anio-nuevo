# Cápsula de Año Nuevo

Cápsula del tiempo navideña. Creas tu cápsula, compartes el enlace y tus amigos te dejan mensajes sellados que **nadie puede leer hasta la medianoche del 1 de enero**: el servidor no entrega el texto antes de esa fecha.

## Cómo funciona
- **Backend:** Node 22 + Express, base de datos SQLite (`node:sqlite`, sin dependencias nativas).
- **Frontend:** HTML, CSS y JS sin build (`public/`). Tipografías: Montserrat y Mountains of Christmas.
- **Seguridad:** sellado en servidor, token de dueño (se guarda solo el hash), límites de uso por IP, validación de entradas, CSP estricta, sin imágenes ni archivos subidos (solo texto).

## Correrlo
```bash
npm install
npm start        # http://localhost:3000
npm test         # 9 pruebas de la API
```

## API
| Método | Ruta | Qué hace |
|---|---|---|
| POST | `/api/capsules` | Crea cápsula `{owner, openAt}`. Devuelve `code` y `ownerToken` (se muestra una sola vez). |
| GET | `/api/capsules/:code` | Estado. Sellada: solo conteo y nombres. Abierta: incluye mensajes. |
| POST | `/api/capsules/:code/messages` | Deja un mensaje `{name, text, question?, color?}`. 409 si ya se abrió. |
| DELETE | `/api/capsules/:code` | Elimina la cápsula (cabecera `x-owner-token`). |
| DELETE | `/api/capsules/:code/messages/:id` | Quita un mensaje, solo después de abrir (dueño). |

## Variables de entorno
Ver `.env.example`. `DB_FILE` debe apuntar a un **disco persistente**; si el disco se borra, se pierden los mensajes.

## Despliegue con Docker
```bash
docker build -t capsula .
docker run -p 3000:3000 -v capsula-data:/data capsula
```
En una plataforma (Railway, Render de pago, Fly.io…): usa el Dockerfile, monta un volumen en `/data` y deja `TRUST_PROXY=1`.

## Pendiente / ideas
- Una sola instancia: SQLite no se comparte entre varias réplicas.
- Copias de seguridad del archivo `.db`.
- Dominio propio (el `.app` exige HTTPS; las plataformas lo dan automático).
