export const maxPlanSize = 20 * 1024 * 1024;
export const planTypes = {
  pdf: 'application/pdf', jpg: 'image/jpeg', jpeg: 'image/jpeg',
  png: 'image/png', webp: 'image/webp'
};
const headerLimit = 64 * 1024;

export function planExtension(name) {
  return name.split('.').at(-1).toLowerCase();
}

export function makePlanPackage(model, plan) {
  const header = JSON.stringify({format: 'villa-madera-plan', version: 1, model,
    reference: plan ? {name: plan.name, size: plan.blob.size} : null});
  return new Blob([header, '\n', ...(plan ? [plan.blob] : [])], {type: 'application/octet-stream'});
}

export async function readPlanPackage(file) {
  if (file.size > maxPlanSize + headerLimit) throw new Error('Archivo demasiado grande');
  const headerBytes = new Uint8Array(await file.slice(0, headerLimit).arrayBuffer());
  const end = headerBytes.indexOf(10);
  if (end < 0) throw new Error('Formato de plano inválido');
  const {format, version, model, reference} = JSON.parse(new TextDecoder().decode(headerBytes.subarray(0, end)));
  if (format !== 'villa-madera-plan' || version !== 1 ||
      !model || typeof model !== 'object' || Array.isArray(model)) throw new Error('Modelo inválido');
  for (const key of ['length', 'returnLength', 'height', 'depth']) {
    if (!Number.isFinite(model[key])) throw new Error('Medidas inválidas');
  }
  const size = file.size - end - 1;
  if (!reference && size === 0) return {model, reference: null};
  if (typeof reference?.name !== 'string' || reference.name.length > 255 ||
      reference.size !== size || size < 1 || size > maxPlanSize) throw new Error('Referencia inválida');
  const extension = planExtension(reference.name);
  if (!Object.hasOwn(planTypes, extension)) throw new Error('Formato de referencia inválido');
  return {model, reference: new File([file.slice(end+1)], reference.name, {type:planTypes[extension]})};
}
