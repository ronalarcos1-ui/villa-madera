const presets = {
  Maderas: [
    ['wood','Madera natural','#b88960','wood'], ['oak','Roble','#bd9567','oak'],
    ['whiteOak','Roble blanqueado','#d4be9a','oak'], ['walnut','Nogal','#694733','wood'],
    ['blackWalnut','Nogal oscuro','#493327','wood'], ['teak','Teca','#b77943','wood'],
    ['pine','Pino','#d8b77e','wood'], ['cedar','Cedro','#a76245','wood'],
    ['maple','Arce','#ded0ac','wood'], ['ash','Fresno','#c8ad83','oak'],
    ['cherry','Cerezo','#a6634a','wood'], ['mahogany','Caoba','#743f33','wood'],
    ['bamboo','Bambú','#c6a36a','oak'], ['birch','Abedul','#d6c19e','wood'],
    ['sapele','Sapeli','#90563f','wood'], ['beech','Haya','#c19575','wood'],
    ['eucalyptus','Eucalipto','#ac8e72','wood'], ['plywood','Contrachapado fenólico','#c6a879','oak']
  ],
  'Tableros y lacados': [
    ['melamine','Melamina','#e3dfd2','melamine'], ['whiteMelamine','Melamina blanca','#f1f0e9','melamine'],
    ['graphiteMelamine','Melamina grafito','#45494a','melamine'], ['sandMelamine','Melamina arena','#c3b398','melamine'],
    ['lacquer','Lacado satinado','#799081','sheen'], ['whiteGloss','Lacado blanco brillante','#eeece7','sheen'],
    ['blackGloss','Lacado negro brillante','#26282a','sheen'], ['matte','Laminado mate','#424b43','melamine'],
    ['sage','Laminado verde salvia','#8e9a80','melamine'], ['navy','Laminado azul noche','#374759','melamine'],
    ['hpl','Laminado de alta presión','#6c6861','melamine'], ['mdf','MDF natural','#b1966e','melamine']
  ],
  'Piedras y superficies': [
    ['quartz','Cuarzo','#eee7da','quartz'], ['quartzWhite','Cuarzo blanco','#f3f0e9','quartz'],
    ['quartzGray','Cuarzo gris','#a6a5a1','quartz'], ['quartzBlack','Cuarzo negro','#323235','quartz'],
    ['granite','Granito','#686867','granite'], ['graniteBlack','Granito negro','#343537','granite'],
    ['granitePink','Granito rosado','#bd8d83','granite'], ['graniteSalt','Granito sal y pimienta','#9b9994','granite'],
    ['marble','Mármol','#f0eee8','marble'], ['carrara','Mármol Carrara','#ecece9','marble'],
    ['calacatta','Mármol Calacatta','#f3ede1','marble'], ['blackMarble','Mármol negro','#333336','marble'],
    ['travertine','Travertino','#caba9e','marble'], ['sintered','Piedra sinterizada','#cfc7b9','marble'],
    ['concrete','Cemento pulido','#a9a59d','concrete'], ['terrazzo','Terrazo','#d2c3ad','granite'],
    ['porcelain','Porcelánico blanco','#e9e7df','sheen'], ['soapstone','Esteatita','#565a58','marble'],
    ['solidSurface','Superficie sólida acrílica','#e5dfd1','melamine']
  ],
  'Metales y vidrio': [
    ['steel','Acero inoxidable','#b4bbba','sheen'], ['hardware','Metal cepillado','#777269','sheen'],
    ['brass','Latón','#a88854','sheen'], ['copper','Cobre','#ae6d4e','sheen'],
    ['aluminum','Aluminio mate','#9da6aa','melamine'], ['blackMetal','Metal negro mate','#333438','melamine'],
    ['glass','Vidrio negro','#282a2a','sheen'], ['frostedGlass','Vidrio esmerilado','#bac8c4','sheen']
  ]
};
export const builtInFinishes = Object.fromEntries(Object.entries(presets).flatMap(([group, entries]) =>
  entries.map(([id, name, color, texture]) => [id, {name, color, texture, group}])));

export const textureOptions = {
  wood:'Veta de madera', oak:'Veta de roble', melamine:'Mate fino', sheen:'Satinado',
  quartz:'Grano de cuarzo', granite:'Grano de granito', marble:'Vetas de mármol', concrete:'Cemento'
};

export function restoreMaterialLibrary(model) {
  const finishes = {...builtInFinishes};
  for (const [id, item] of Object.entries(model?.customMaterials ?? {}).slice(0,60)) {
    if (!/^custom-[a-f0-9-]{36}$/i.test(id) || typeof item?.name !== 'string' ||
        !item.name.trim() || !/^#[a-f0-9]{6}$/i.test(item.color) ||
        !Object.hasOwn(textureOptions, item.texture)) continue;
    finishes[id] = {name:item.name.trim().slice(0,70), color:item.color, texture:item.texture, group:'Personalizados'};
  }
  const retired = new Set((Array.isArray(model?.retiredMaterials) ? model.retiredMaterials : [])
    .filter(id => Object.hasOwn(finishes, id)));
  return {finishes, retired};
}

export function listMaterials(select, finishes, retired, selected, manage = false) {
  const groups = new Map();
  for (const [id, finish] of Object.entries(finishes)) {
    const hidden = retired.has(id);
    if (hidden && !manage && id !== selected) continue;
    const group = hidden ? (manage ? 'Retirados' : 'En uso') : finish.group;
    if (!groups.has(group)) {
      const element = document.createElement('optgroup');
      element.label = group;
      groups.set(group, element);
    }
    groups.get(group).append(new Option(finish.name, id));
  }
  select.replaceChildren(...groups.values());
  if (selected) select.value = selected;
  if (manage && !select.value && select.options.length) select.selectedIndex = 0;
}
