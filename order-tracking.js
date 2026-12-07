import {setupPlanFiles} from './plan-files.js?v=descargar';
import {setupKitchenModel} from './kitchen-model.js?v=acabado-estable';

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
  const kitchenModel = setupKitchenModel(element('orderModel'));
  const planFiles = setupPlanFiles(client, 'villa-order-plans', 'order', kitchenModel,
    id => dialog.open && currentId === id && !element('owner').hidden);
  let currentId;
  let saving = false;
  let offset = 0;
  let requestId = 0;

  function open(record) {
    currentId = record?.id || crypto.randomUUID();
    form.reset();
    planFiles.reset();
    kitchenModel.reset(record?.preview_model);
    for (const name of ['customer', 'contact', 'details', 'status', 'total', 'paid']) {
      if (record) form.elements.namedItem(name).value = record[name] ?? '';
    }
    element('orderDialogTitle').textContent = record ? 'Editar cotización o pedido' : 'Registrar cotización o pedido';
    message.textContent = '';
    dialog.showModal();
    form.elements.namedItem('customer').focus();
    if (record) planFiles.load(record.id);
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
    planFiles.reset();
  }

  element('newOrder').addEventListener('click', () => open());
  filter.addEventListener('change', () => load());
  more.addEventListener('click', () => load(true));
  close.addEventListener('click', () => dialog.close());
  dialog.addEventListener('close', () => { if (!dialog.open) planFiles.reset(); });
  dialog.addEventListener('cancel', event => { if (saving) event.preventDefault(); });
  form.addEventListener('submit', async event => {
    event.preventDefault();
    if (saving || element('owner').hidden) return;
    if (planFiles.isImporting()) {
      message.textContent = 'Espera a que termine la importación del plano.';
      return;
    }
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
      if (planFiles.hasPending()) {
        message.textContent = 'Subiendo planos…';
        await planFiles.upload(record.id);
        if (!dialog.open) return;
        if (planFiles.hasPending()) {
          message.textContent = 'El registro se guardó. Algunos planos quedaron pendientes. Pulsa Guardar registro para reintentar.';
          planFiles.load(record.id);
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
