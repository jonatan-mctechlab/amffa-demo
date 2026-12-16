# Demo Atención al Socio · Configuración

## 1. Supabase (proyecto `bfflzbhrtaqenofharyt`)

1. **SQL Editor:** ejecutar una vez `supabase/migrations/20261216000000_demo.sql`.
2. **Edge Functions → Secrets:**
   - `GEMINI_API_KEY`: clave de Gemini.
   - `AMF_INTEGRATION_TOKEN`: un texto largo al azar. Es el mismo valor que va en el Secret de Botmaker.
   - `AMF_BOTMAKER_TOKEN`: token de la API de Botmaker de la cuenta AMFFA. Se usa para leer audios y fotos.
   - `AMF_TESTERS` (recomendado): números habilitados, separados por coma y sin "+" (por ejemplo `5491122334455,5491166778899`). Si está vacío, responde a todos.
   - `AMF_GEMINI_MODEL` (opcional): por defecto `gemini-3.5-flash`.
3. **GitHub → Settings → Secrets → Actions:** `SUPABASE_ACCESS_TOKEN`, un token personal de Supabase para publicar la función.

## 2. Botmaker (chatbot "Demo Gerencia AMFFA")

Crear a mano estas variables: `amf_respuesta`, `amf_salida`, `amf_nota`, `amf_prioridad`, `amf_ultimo_id`.

1. **Secret del bot:** header `X-AMF-Integration` con el mismo valor que `AMF_INTEGRATION_TOKEN`.
2. **Acción de código `AMF-PROCESAR-TURNO`:** pegar `botmaker/AMF-PROCESAR-TURNO.js`.
3. **Flujo:**
   - **Inicio de conversación y "Mensaje por defecto" (cualquier mensaje):** ejecutan `AMF-PROCESAR-TURNO`.
   - **Condición `amf_salida = RESPONDER`:** mensaje con `${amf_respuesta}`, y queda esperando el próximo mensaje.
   - **Condición `amf_salida = DERIVAR`:**
     - mensaje con `${amf_respuesta}`;
     - nota de usuario con `${amf_nota}`;
     - etiqueta `AMF-derivado`, o `AMF-urgente` si `amf_prioridad = alta`;
     - transferir a la cola de agentes.
   - **`amf_salida = IGNORAR`:** no hace nada.
4. **Mensajes de bienvenida:** sacarlos o dejarlos vacíos. La bienvenida la da el servidor.

## 3. Guion sugerido para la demo

| Paso | Qué escribir | Qué muestra |
| --- | --- | --- |
| 1 | "Hola" y después el DNI `30111222` | Validación contra el padrón: María, Plan Premium Plata, La Plata |
| 2 | Audio: "¿Mi plan cubre una resonancia de rodilla?" | Transcripción, cobertura del plan, necesidad de autorización y prestador preferido de la zona |
| 3 | Foto de una orden de ecografía con sus datos | Lectura de la orden y autorización con número |
| 4 | Foto de una orden de cirugía | Derivación a Autorizaciones con el caso armado (nota para el agente) |
| 5 | `#reiniciar`, DNI `27333444` y después `#aviso` | Aviso de deuda con las dos opciones |
| 6 | "Pago hoy" y foto del comprobante | Alias, lectura del comprobante y registro para Tesorería |
| 7 | "Pasame mi cuenta corriente" | Movimientos y saldo |
| 8 | `#reiniciar`, DNI `25555666` y "Me quiero dar de baja" → motivo | Registro del motivo y derivación con resumen de retención |

`#ayuda` lista los comandos y el padrón; `#reiniciar` cierra la sesión y vuelve a pedir el DNI.

**Padrón en vivo (tabla `amf_socios`):** el bot la lee en cada mensaje. Si se cambia el DNI de un socio con la sesión abierta, el siguiente mensaje cierra la sesión y el DNI viejo ya no entra. Cambiar `cuotas_adeudadas` modifica la deuda y la cuenta corriente al instante.
Los casos quedan registrados en la tabla `amf_casos`, para mostrarlos en Supabase.
