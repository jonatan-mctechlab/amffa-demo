# Demo · Atención al Socio por WhatsApp

Subbot de demostración: Botmaker como transporte y un servidor en Supabase que entiende texto, audio y fotos con IA.
Las reglas (cobertura, prestadores, deuda, autorizaciones) las decide el código, no la IA. Todos los datos son ficticios.

- `supabase/functions/amffa-bot/`
  - `data.ts`: planes, prácticas, prestadores y socios de demo.
  - `rules.ts`: reglas determinísticas.
  - `ai.ts`: lectura con Gemini y descarga de adjuntos.
  - `brain.ts`: flujo de cada turno.
  - `index.ts`: servidor.
- `supabase/migrations/`: tablas `amf_sesiones` y `amf_casos`.
- `botmaker/AMF-PROCESAR-TURNO.js`: acción de código.
- `docs/CONFIGURACION.md`: pasos de configuración y guion de la demo.

Pruebas: `deno test -A tests/`.
