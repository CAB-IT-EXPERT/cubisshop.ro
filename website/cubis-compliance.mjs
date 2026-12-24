// These fields are stored on products as before. Empty fields inherit the store
// defaults at display time, so editing a product never freezes the defaults.
export const sections = [
  { title: 'Identificare', local: true, fields: [
    { key: 'product_model', label: 'Model', max: 180 },
    { key: 'product_identifier', label: 'Identificator produs', max: 180 },
  ] },
  { title: 'Producător', fields: [
    { key: 'manufacturer_address', label: 'Adresă poștală', max: 500 },
    { key: 'manufacturer_email', label: 'E-mail producător', max: 254, type: 'email' },
  ] },
  { title: 'Persoana responsabilă în UE', fields: [
    { key: 'eu_responsible_person_name', label: 'Nume sau companie', max: 180 },
    { key: 'eu_responsible_person_email', label: 'E-mail de contact', max: 254, type: 'email' },
    { key: 'eu_responsible_person_address', label: 'Adresă poștală în UE', max: 500, wide: true },
  ] },
  { title: 'Siguranță și documente', fields: [
    { key: 'safety_warnings_ro', label: 'Avertismente în limba română', max: 10000, type: 'text', wide: true },
    { key: 'safety_documents', label: 'Instrucțiuni de siguranță', type: 'links', max: 20020 },
    { key: 'compliance_documents', label: 'Documente de conformitate', type: 'links', max: 20020 },
  ] },
];

export function fieldsFor(local) {
  return sections.filter(s => local || !s.local).flatMap(s => s.fields);
}

export function asText(value) {
  return Array.isArray(value) ? value.join('\n') : String(value ?? '').trim();
}

function splitLines(value) {
  return [...new Set(asText(value).split(/\r?\n/).map(v => v.trim()).filter(Boolean))];
}

export function prepare(values, local) {
  const clean = {};
  for (const field of fieldsFor(local)) {
    const value = asText(values[field.key]);
    if (value.length > field.max) throw new Error(field.label + ' depășește limita de caractere.');
    if (field.type === 'email' && value && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)) {
      throw new Error('Verifică adresa din câmpul „' + field.label + '”.');
    }
    if (field.type === 'links') {
      const links = splitLines(value);
      if (links.length > 20 || links.some(link => {
        try {
          const url = new URL(link);
          return link.length > 1000 || !/^https?:\/\//i.test(link) || !!url.username || !!url.password || /\s/.test(link);
        } catch { return true; }
      })) throw new Error('În „' + field.label + '” poți pune maximum 20 de linkuri http sau https, câte unul pe rând.');
      clean[field.key] = local ? links.join('\n') : links;
    } else clean[field.key] = value;
  }
  return clean;
}

export function withDefaults(product, defaults = {}) {
  const result = { ...product };
  for (const { key } of fieldsFor(false)) {
    if (!asText(product[key]) && asText(defaults[key])) result[key] = defaults[key];
  }
  return result;
}

export async function request(base, token, productId, draft) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 9000);
  try {
    const url = base.replace(/\/$/, '') + '/compliance-api.php' + (productId ? '?product=' + encodeURIComponent(productId) : '');
    const response = await fetch(url, {
      signal: controller.signal, cache: 'no-store', redirect: 'error',
      ...(draft ? {
        method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Auth-Token': token },
        body: JSON.stringify(draft),
      } : {}),
    });
    const data = await response.json().catch(() => null);
    if (!response.ok || !data?.defaults || !data.version || typeof data.showLegalNotice !== 'boolean') {
      return { error: data?.error || 'Nu am putut citi setările de conformitate.' };
    }
    return data;
  } catch {
    return { error: 'Verifică legătura cu magazinul și încearcă din nou.' };
  } finally {
    clearTimeout(timer);
  }
}
