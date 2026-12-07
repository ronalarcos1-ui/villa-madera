import {applyPlanVision} from './plan-vision.js?v=interpretar';
import {maxPlanSize, planTypes, planExtension, makePlanPackage} from './plan-package.js';
import {setupKitchenModel} from './kitchen-model.js?v=studio3d4';

const storeName = 'drafts';

function openDraftDatabase() {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open('villa-madera-sketches', 1);
    request.onupgradeneeded = () => request.result.createObjectStore(storeName);
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
    request.onblocked = () => reject(new Error('Almacenamiento ocupado'));
  });
}

async function draftTransaction(mode, action) {
  const database = await openDraftDatabase();
  try {
    return await new Promise((resolve, reject) => {
      const transaction = database.transaction(storeName, mode);
      const request = action(transaction.objectStore(storeName));
      transaction.oncomplete = () => resolve(request.result);
      transaction.onabort = () => reject(transaction.error);
      transaction.onerror = () => reject(transaction.error);
    });
  } finally {
    database.close();
  }
}

export function setupSketchWorkspace(client) {
  const element = id => document.getElementById(id);
  const input = element('sketchPlan');
  const importButton = element('sketchImport');
  const save = element('sketchSave');
  const download = element('sketchDownload');
  const image = element('sketchImage');
  const link = element('sketchReference');
  const reference = element('sketchFile');
  const status = element('sketchStatus');
  const title = element('sketchTitle');
  const model = setupKitchenModel(element('sketchModel'));
  let account = null;
  let generation = 0;
  let plan = null;
  let previewUrl = '';
  let loading = false;

  function showPlan() {
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    previewUrl = plan ? URL.createObjectURL(plan.blob) : '';
    reference.hidden = !plan;
    image.hidden = !plan || plan.blob.type === 'application/pdf';
    if (image.hidden) image.removeAttribute('src');
    else image.src = previewUrl;
    if (plan) {
      link.href = previewUrl;
      link.textContent = 'Abrir referencia · ' + plan.name;
    } else link.removeAttribute('href');
  }

  function clear() {
    generation++;
    account = null;
    plan = null;
    loading = false;
    title.value = '';
    input.value = '';
    status.textContent = '';
    importButton.disabled = true;
    save.disabled = true;
    download.disabled = true;
    model.reset();
    showPlan();
  }

  async function open(ownerId) {
    if (!ownerId || ownerId === account) return;
    clear();
    account = ownerId;
    const current = generation;
    loading = true;
    status.textContent = 'Cargando borrador…';
    try {
      const draft = await draftTransaction('readonly', store => store.get(ownerId));
      if (current !== generation) return;
      title.value = draft?.title ?? '';
      plan = draft?.plan ?? null;
      showPlan();
      model.reset(draft?.model);
      status.textContent = draft ? 'Borrador recuperado de este navegador.' : '';
    } catch {
      if (current === generation) status.textContent = 'No se pudo leer el borrador guardado. Puedes trabajar en un boceto nuevo.';
    } finally {
      if (current === generation) {
        model.activate();
        loading = false;
        importButton.disabled = false;
        save.disabled = false;
        download.disabled = false;
      }
    }
  }

  importButton.addEventListener('click', () => input.click());
  input.addEventListener('change', async () => {
    const file = input.files[0];
    input.value = '';
    if (!account || !file) return;
    const format = planExtension(file.name);
    if (!Object.hasOwn(planTypes, format) || !file.size || file.size > maxPlanSize) {
      status.textContent = 'Elige un PDF, JPG, PNG o WebP de hasta 20 MB.';
      return;
    }
    plan = {name: file.name, blob: file.slice(0, file.size, planTypes[format])};
    showPlan();
    model.startEmpty();
    const imported = plan;
    const active = () => !!account && plan === imported;
    save.disabled = true;
    download.disabled = true;
    await applyPlanVision(client, new File([imported.blob], imported.name, {type: imported.blob.type}), model, active, message => {
      status.textContent = message + (model.read()?.emptyLayout ? ' Agrega muebles manualmente usando las medidas del plano.' : '');
    });
    if (active()) {
      save.disabled = false;
      download.disabled = false;
    }
  });
  image.addEventListener('error', () => { image.hidden = true; });

  download.addEventListener('click', () => {
    if (!account || loading) return;
    const snapshot = model.read();
    if (!snapshot) return;
    const file = makePlanPackage(snapshot, plan);
    const url = URL.createObjectURL(file);
    const link = document.createElement('a');
    const name = title.value.trim().replace(/[^\p{L}\p{N} _-]+/gu, '').slice(0, 90) || 'boceto-villa-madera';
    link.href = url;
    link.download = name + '.vmplano';
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    status.textContent = 'Plano descargado. Elige este archivo en Importar plano de una ficha.';
  });

  save.addEventListener('click', async () => {
    if (!account || loading) return;
    const owner = account;
    const current = generation;
    const draft = {title: title.value.trim(), plan, model: model.read()};
    save.disabled = true;
    status.textContent = 'Guardando borrador…';
    try {
      await draftTransaction('readwrite', store => store.put(draft, owner));
      if (current === generation) status.textContent = 'Borrador guardado en este navegador.';
    } catch {
      if (current === generation) status.textContent = 'No se pudo guardar en este navegador. Tu boceto sigue abierto.';
    } finally {
      if (current === generation) save.disabled = false;
    }
  });

  return {open, clear};
}
