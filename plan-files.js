import {applyPlanVision} from './plan-vision.js?v=interpretar';
import {maxPlanSize, planTypes, planExtension, readPlanPackage} from './plan-package.js';

export function setupPlanFiles(client, bucket, prefix, kitchenModel, isOpen) {
  const find = suffix => document.getElementById(prefix + suffix);
  const plans = client.storage.from(bucket);
  const planInput = find('Plans');
  const importButton = find('PlansImport');
  const planStatus = find('PlansStatus');
  const pendingList = find('PendingPlans');
  const savedList = find('SavedPlans');
  let pendingPlans = [];
  let planRequestId = 0;
  let importVersion = 0;
  let importing = false;
  importButton.addEventListener('click', () => planInput.click());

  function resetPlans() {
    planRequestId++;
    importVersion++;
    importing = false;
    importButton.disabled = false;
    pendingPlans = [];
    kitchenModel.reset();
    pendingList.replaceChildren();
    pendingList.hidden = true;
    savedList.replaceChildren();
    savedList.hidden = true;
    planStatus.textContent = '';
  }

  function renderPendingPlans() {
    pendingList.replaceChildren();
    for (const plan of pendingPlans) {
      const item = document.createElement('li');
      item.textContent = plan.file.name + ' ';
      const remove = document.createElement('button');
      remove.type = 'button';
      remove.textContent = 'Quitar';
      remove.setAttribute('aria-label', 'Quitar ' + plan.file.name);
      remove.addEventListener('click', () => {
        pendingPlans = pendingPlans.filter(entry => entry !== plan);
        renderPendingPlans();
        importButton.focus();
      });
      item.append(remove);
      pendingList.append(item);
    }
    pendingList.hidden = !pendingPlans.length;
  }

  function queueFile(file) {
    const extension = planExtension(file.name);
    if (!Object.hasOwn(planTypes, extension) || !file.size || file.size > maxPlanSize) return false;
    const stem = file.name.slice(0, -extension.length - 1)
      .normalize('NFD').replace(/\p{M}/gu, '').replace(/[^a-z0-9_-]+/gi, '-').slice(0, 100);
    const objectName = crypto.randomUUID() + '-' + (stem || 'plano') + '.' + extension;
    pendingPlans.push({file, objectName, contentType: planTypes[extension]});
    return true;
  }

  planInput.addEventListener('change', async () => {
    const files = [...planInput.files];
    planInput.value = '';
    const version = ++importVersion;
    const errors = [];
    let modelRestored = false;
    let reference;
    importing = true;
    importButton.disabled = true;
    for (const file of files) {
      if (planExtension(file.name) !== 'vmplano') {
        if (queueFile(file)) reference ??= pendingPlans.at(-1);
        else errors.push(file.name);
        continue;
      }
      if (modelRestored) {
        errors.push(file.name);
        continue;
      }
      try {
        const {model, reference} = await readPlanPackage(file);
        if (version !== importVersion) return;
        kitchenModel.reset(model);
        if (reference) queueFile(reference);
        modelRestored = true;
      } catch {
        if (version !== importVersion) return;
        errors.push(file.name);
      }
    }

    renderPendingPlans();
    if (pendingPlans.length) kitchenModel.activate();
    const report = message => {
      planStatus.textContent = [
        message,
        errors.length ? 'No se pudieron importar: ' + errors.join(', ') : ''
      ].filter(Boolean).join(' ');
    };
    report(modelRestored ? 'Boceto importado. Guarda para conservar los ajustes.' : '');
    if (reference && !modelRestored) {
      const file = new File([reference.file], reference.file.name, {type: reference.contentType});
      await applyPlanVision(client, file, kitchenModel,
        () => version === importVersion && pendingPlans.includes(reference), report);
    }
    if (version !== importVersion) return;
    importing = false;
    importButton.disabled = false;
  });

  async function downloadPlan(id, objectName, button) {
    button.disabled = true;
    try {
      const {data, error} = await plans.download(id + '/' + objectName);
      if (error) throw error;
      if (!isOpen(id)) return;
      const url = URL.createObjectURL(data);
      const link = document.createElement('a');
      link.href = url;
      link.download = objectName.slice(37);
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch {
      if (isOpen(id)) planStatus.textContent = 'No se pudo descargar el plano. Inténtalo de nuevo.';
    } finally {
      button.disabled = false;
    }
  }

  async function loadPlans(id) {
    const request = ++planRequestId;
    planStatus.textContent = 'Cargando planos…';
    try {
      const files = [];
      const limit = 100;
      for (let offset = 0; ; offset += limit) {
        const {data, error} = await plans.list(id, {limit, offset, sortBy: {column: 'name', order: 'asc'}});
        if (request !== planRequestId || !isOpen(id)) return;
        if (error) throw error;
        files.push(...data.filter(file => file.id));
        if (data.length < limit) break;
      }
      savedList.replaceChildren(...files.map(file => {
        const item = document.createElement('li');
        const download = document.createElement('button');
        download.type = 'button';
        download.textContent = 'Descargar ' + file.name.slice(37);
        download.addEventListener('click', () => downloadPlan(id, file.name, download));
        item.append(download);
        return item;
      }));
      savedList.hidden = !files.length;
      if (files.length) kitchenModel.activate();
      planStatus.textContent = files.length ? 'Planos guardados' : 'Aún no hay planos guardados.';
    } catch {
      if (request === planRequestId) planStatus.textContent = 'No se pudieron cargar los planos. Vuelve a abrir el registro para reintentar.';
    }
  }

  async function uploadPendingPlans(id) {
    for (const plan of [...pendingPlans]) {
      if (!isOpen(id)) return;
      try {
        const {error} = await plans.upload(id + '/' + plan.objectName, plan.file, {
          contentType: plan.contentType,
          upsert: true
        });
        if (error) throw error;
        pendingPlans = pendingPlans.filter(entry => entry !== plan);
      } catch {
        // The same destination is retried when the administrator saves again.
      }
    }
    renderPendingPlans();
  }


  return {
    reset: resetPlans,
    load: loadPlans,
    upload: uploadPendingPlans,
    hasPending: () => pendingPlans.length > 0,
    isImporting: () => importing
  };
}
