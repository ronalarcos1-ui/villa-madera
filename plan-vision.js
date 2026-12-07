const messages = {
  not_configured: 'El análisis automático está pendiente de conectar con Gemini. El plano queda como referencia.',
  quota: 'Gemini alcanzó su cuota de solicitudes. Intenta más tarde.',
  provider: 'Gemini no pudo procesar el plano. Revisa la disponibilidad de la clave y del modelo.',
  unsupported: 'No se pudo identificar una distribución de cocina en este plano. Puedes usar el archivo como referencia.',
  file: 'El análisis admite PDF, JPG, PNG y WebP de hasta 20 MB.',
  session: 'Vuelve a iniciar sesión para analizar el plano.',
  owner: 'Solo la cuenta propietaria puede analizar planos.'
};

export async function applyPlanVision(client, file, model, active, report) {
  if (!active()) return;
  report('Interpretando el plano para crear el boceto 3D…');
  try {
    const body = new FormData();
    body.set('file', file);
    const {data, error} = await client.functions.invoke('interpret-plan', {body});
    if (!active()) return;
    if (error) {
      const result = await error.context?.json?.().catch(() => null);
      if (active()) report(messages[result?.code] || 'El análisis no está disponible en este momento. El plano queda como referencia.');
      return;
    }
    if (!model.applyLayout(data?.modules, data?.estimated)) {
      report(messages.unsupported);
      return;
    }
    report(data.estimated
      ? 'Modelo generado con medidas estimadas. Revisa los tamaños antes de guardarlo.'
      : 'Modelo generado. Revisa las medidas y posiciones antes de guardarlo.');
  } catch {
    if (active()) report('No se pudo analizar el plano. Puedes usarlo como referencia.');
  }
}
