# Cápsula 2026

Cápsula del tiempo navideña de Año Nuevo: creas tu cápsula, compartes el enlace y tus amigos te dejan mensajes sellados que se abren a medianoche del 31 de diciembre.

## Funciones del prototipo
- Crear cápsula (se abre en Año Nuevo o en un año) con código de 6 caracteres.
- Mensajes sellados con pregunta del día (26–31 dic) y color de sobre.
- Frasco que se llena de sobres, cuenta regresiva y lista de quién ya escribió.
- Al abrirse: resumen "Tu 2026 según tus amigos" y todos los mensajes.
- Modo ejemplo (`#demo`) y modo prueba para ver la apertura sin esperar.

## Notas técnicas
- Un solo archivo `index.html`, sin build.
- Guarda los datos con la base de datos de los artifacts de Claude (`claude.use("db")`). Para usarlo fuera de Claude hay que cambiar esa capa por un backend propio (por ejemplo Firebase o Supabase) en las funciones `openCap`, el envío de mensajes y la creación de cápsulas.
- El sellado es solo visual en el cliente: un backend real debería esconder los mensajes hasta la hora de apertura.
