(() => {
  const defaults = {
    heroTitle: 'Muebles que transforman tus espacios',
    heroText: 'Diseño y fabricación a medida para hogares y negocios.',
    catalogTitle: 'Explora nuestro catálogo',
    orderInstructions: 'Agrega los muebles al carrito y envíanos la lista para cotizar. Si buscas un mueble a medida, incluye las dimensiones y el acabado que tienes en mente.',
    deliveryInfo: 'Indícanos tu municipio o barrio para confirmar cobertura, costo de entrega y plazo.',
    font: 'system',
    catalogFirst: false
  };
  const fonts = {
    system: 'system-ui',
    serif: 'Georgia, serif',
    sans: 'Arial, sans-serif'
  };
  const httpsImage = value => {
    try {
      const url = new URL(value);
      return url.protocol === 'https:' ? url.href : '';
    } catch {
      return '';
    }
  };

  function apply(settings) {
    const design = {...defaults, ...settings.design};
    const byId = id => document.getElementById(id);
    byId('brand').textContent = settings.title || 'Villa Madera';
    document.querySelector('header').style.backgroundColor =
      /^#[0-9a-f]{6}$/i.test(settings.color) ? settings.color : '';
    document.body.style.fontFamily = Object.hasOwn(fonts, design.font) ? fonts[design.font] : fonts.system;
    for (const key of ['heroTitle', 'heroText', 'catalogTitle', 'orderInstructions', 'deliveryInfo']) {
      byId(key).textContent = typeof design[key] === 'string' ? design[key] : defaults[key];
    }
    byId('deliveryInfo').parentElement.hidden = !byId('deliveryInfo').textContent.trim();
    for (const id of ['logo', 'cover']) {
      const img = byId(id);
      const url = httpsImage(settings[id]);
      if (img.getAttribute('src') === (url || null)) continue;
      img.hidden = !url;
      if (url) img.src = url;
      else img.removeAttribute('src');
    }
    const palette=design.colors||{};
    for(const [key,fallback] of Object.entries({"pageBg":"#fffdf8","pageText":"#292820","headingColor":"#292820","buttonColor":"#52683c","buttonText":"#ffffff","headerText":"#ffffff","heroTextColor":"#ffffff","panelColor":"#f0eee5","footerColor":"#52683c","footerText":"#ffffff"})){const value=palette[key];document.documentElement.style.setProperty('--vm-'+key,/^#[0-9a-f]{6}$/i.test(value)?value:fallback);}
    const hero = byId('heroSection');
    const catalog = byId('catalogSection');
    if (design.catalogFirst === true) hero.before(catalog);
    else catalog.before(hero);
  }

  window.storefrontDesign = {defaults, apply, httpsImage};
})();
