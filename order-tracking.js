import {setupKitchenModel} from './kitchen-model.js';

const orderStatuses = {
  quote: 'Cotización',
  confirmed: 'Confirmado',
  production: 'En fabricación',
  delivered: 'Entregado',
  cancelled: 'Cancelado'
};
const money = new Intl.NumberFormat('es-CO', {style: 'currency', currency: 'COP'});
const date = new Intl.DateTimeFormat('es-CO', {dateStyle: 'medium', timeZone: 'America/Bogota'});
const pageSize = 25;
const maxPlanSize = 20 * 1024 * 1024;
const planTypes = {
  pdf: 'application/pdf', jpg: 'image/jpeg', jpeg: 'image/jpeg',
  png: 'image/png', webp: 'image/webp'
};

export function setupOrderTracking(client) {
  const element = id => document.getElementById(id);
  const dialog = element('orderDialog');
  const form = element('orderForm');
  const fields = element('orderFields');
  const message = element('orderStatus');
  const list = element('orderList');
  const listStatus = element('orderListStatus');
  const filter = element('orderFilter');
  const more = element('moreOrders');
  const close = element('closeOrder');
  const kitchenModel = setupKitchenModel();
  const plans = client.storage.from('villa-order-plans');
  const planInput = element('orderPlans');
  const planStatus = element('orderPlansStatus');
  const pendingList = element('orderPendingPlans');
  const savedList = element('orderSavedPlans');
  let pendingPlans = [];
  let planRequestId = 0;
  let currentId;
  let saving = false;
  let offset = 0;
  let requestId = 0;

  function open(record) {
    currentId = record?.id || crypto.randomUUID();
    form.reset();
    resetPlans();
    kitchenModel.reset(record?.preview_model);
    for (const name of ['customer', 'contact', 'details', 'status', 'total', 'paid']) {
      if (record) form.elements.namedItem(name).value = record[name] ?? '';
    }
    element('orderDialogTitle').textContent = record ? 'Editar cotización o pedido' : 'Registrar cotización o pedido';
    message.textContent = '';
    dialog.showModal();
    form.elements.namedItem('customer').focus();
    if (record) loadPlans(record.id);
  }

  function resetPlans() {
    planRequestId++;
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
        planInput.focus();
      });
      item.append(remove);
      pendingList.append(item);
    }
    pendingList.hidden = !pendingPlans.length;
  }

  planInput.addEventListener('change', () => {
    const errors = [];
    for (const file of planInput.files) {
      const extension = file.name.split('.').at(-1).toLowerCase();
      if (!Object.hasOwn(planTypes, extension) || !file.size || file.size > maxPlanSize) {
        errors.push(file.name);
        continue;
      }
      const stem = file.name.slice(0, -extension.length - 1)
        .normalize('NFD').replace(/\p{M}/gu, '').replace(/[^a-z0-9_-]+/gi, '-').slice(0, 100);
      const objectName = crypto.randomUUID() + '-' + (stem || 'plano') + '.' + extension;
      pendingPlans.push({file, objectName, contentType: planTypes[extension]});
    }
    planInput.value = '';
    renderPendingPlans();
    if (pendingPlans.length) kitchenModel.activate();
    planStatus.textContent = errors.length
      ? 'Archivos omitidos por formato o tamaño: ' + errors.join(', ')
      : '';
  });

  async function downloadPlan(id, objectName, button) {
    button.disabled = true;
    try {
      const {data, error} = await plans.download(id + '/' + objectName);
      if (error) throw error;
      if (!dialog.open || currentId !== id || element('owner').hidden) return;
      const url = URL.createObjectURL(data);
      const link = document.createElement('a');
      link.href = url;
      link.download = objectName.slice(37);
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch {
      if (dialog.open && currentId === id) planStatus.textContent = 'No se pudo descargar el plano. Inténtalo de nuevo.';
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
        if (request !== planRequestId || !dialog.open) return;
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
      if (!dialog.open || currentId !== id || element('owner').hidden) return;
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

  function renderRecord(record) {
    const row = document.createElement('li');
    const title = document.createElement('strong');
    title.textContent = record.customer;
    row.append(title);
    const amounts = [
      'Total: ' + (record.total == null ? 'Por definir' : money.format(record.total)),
      'Recibido: ' + money.format(record.paid)
    ];
    if (record.total != null) amounts.push('Saldo: ' + money.format(Number(record.total) - Number(record.paid)));
    for (const text of [
      orderStatuses[record.status] + ' · ' + date.format(new Date(record.created_at)),
      record.contact, record.details, amounts.join(' · ')
    ]) {
      if (!text) continue;
      const paragraph = document.createElement('p');
      paragraph.textContent = text;
      row.append(paragraph);
    }
    const edit = document.createElement('button');
    edit.type = 'button';
    edit.textContent = 'Editar';
    edit.setAttribute('aria-label', 'Editar registro de ' + record.customer);
    edit.addEventListener('click', () => open(record));
    row.append(edit);
    return row;
  }

  async function load(append = false) {
    const request = ++requestId;
    if (!append) {
      offset = 0;
      list.replaceChildren();
    }
    more.disabled = true;
    listStatus.textContent = 'Cargando registros…';
    try {
      let query = client.from('order_tracking')
        .select('id,customer,contact,details,status,total,paid,created_at,preview_model')
        .order('created_at', {ascending: false}).order('id', {ascending: false});
      if (filter.value) query = query.eq('status', filter.value);
      const {data, error} = await query.range(offset, offset + pageSize);
      if (request !== requestId) return;
      if (error) throw error;
      const rows = data.slice(0, pageSize);
      list.append(...rows.map(renderRecord));
      offset += rows.length;
      listStatus.textContent = offset ? '' : 'Aún no hay registros con este filtro.';
      more.hidden = data.length <= pageSize;
    } catch {
      if (request === requestId) listStatus.textContent = 'No se pudieron cargar los registros. Vuelve a abrir esta sección para reintentar.';
    } finally {
      if (request === requestId) more.disabled = false;
    }
  }

  function clear() {
    requestId++;
    list.replaceChildren();
    listStatus.textContent = '';
    more.hidden = true;
    if (dialog.open) dialog.close();
    form.reset();
    resetPlans();
  }

  element('newOrder').addEventListener('click', () => open());
  filter.addEventListener('change', () => load());
  more.addEventListener('click', () => load(true));
  close.addEventListener('click', () => dialog.close());
  dialog.addEventListener('close', () => { if (!dialog.open) resetPlans(); });
  dialog.addEventListener('cancel', event => { if (saving) event.preventDefault(); });
  form.addEventListener('submit', async event => {
    event.preventDefault();
    if (saving || element('owner').hidden) return;
    const values = new FormData(form);
    const total = values.get('total') === '' ? null : Number(values.get('total'));
    const paid = Number(values.get('paid'));
    const record = {
      id: currentId,
      customer: values.get('customer').trim(),
      contact: values.get('contact').trim() || null,
      details: values.get('details').trim(),
      status: values.get('status'),
      total, paid, preview_model: kitchenModel.read()
    };
    if (!record.customer || !record.details) {
      message.textContent = 'Escribe el nombre del cliente y los detalles del pedido.';
      return;
    }
    if (total != null && paid > total) {
      message.textContent = 'El valor recibido no puede superar el total acordado.';
      return;
    }
    saving = true;
    fields.disabled = true;
    close.disabled = true;
    message.textContent = 'Guardando…';
    try {
      const {error} = await client.from('order_tracking').upsert(record).select('id').single();
      if (error) throw error;
      if (!dialog.open) return;
      if (pendingPlans.length) {
        message.textContent = 'Subiendo planos…';
        await uploadPendingPlans(record.id);
        if (!dialog.open) return;
        if (pendingPlans.length) {
          message.textContent = 'El registro se guardó. Algunos planos quedaron pendientes. Pulsa Guardar registro para reintentar.';
          loadPlans(record.id);
          load();
          return;
        }
      }
      if (filter.value && filter.value !== record.status) filter.value = '';
      dialog.close();
      load();
    } catch {
      message.textContent = 'No se pudo guardar el registro. Puedes volver a intentarlo.';
    } finally {
      saving = false;
      fields.disabled = false;
      close.disabled = false;
    }
  });

  return {load, clear};
}
