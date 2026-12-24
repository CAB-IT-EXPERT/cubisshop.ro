// The sandbox never receives auth tokens, file paths or private company fields.
function html() {
  return require('./about-frame.json').html.replace('/* manrope */', () => require('./delivery-fonts.json').style);
}
function details(company) {
  const keys = ['legal_name','cui','registration_number','address','postal_code','city','county','country','phone','email'];
  const record = Object.fromEntries(keys.map(key => [key, String(company?.[key] || '').trim()]));
  record.whatsapp_number = company?.whatsapp_enabled ? require('./whatsapp').phoneNumber(record.phone) : '';
  return record;
}
async function request(base, token, input) {
  if (!token || !['load','save'].includes(input?.type)) return { error:'Autentifică-te din nou.' };
  const save = input.type === 'save';
  const body = save ? { action:'save', page:input.page, version:input.version } : { action:'load' };
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), save ? 60000 : 15000);
  try {
    const response = await fetch(base.replace(/\/$/,'') + '/about-api.php', {
      method:'POST', cache:'no-store', redirect:'error', signal:controller.signal,
      headers:{ 'Content-Type':'application/json', 'X-Auth-Token':token },
      body:JSON.stringify(body),
    });
    const data = await response.json().catch(() => null);
    if (!response.ok || !data?.version || ((save || data.page !== null) && !data.page?.blocks?.length)) {
      return { error: data?.error || (response.status === 413 ? 'Salvează fotografiile în mai multe etape.' : 'Pagina nu a putut fi sincronizată.'), conflict:response.status === 409 };
    }
    return { version:data.version, page:data.page };
  } catch {
    return { error:'Nu am putut contacta magazinul. Verifică conexiunea și încearcă din nou.' };
  } finally { clearTimeout(timer); }
}
async function respond(message, call, company) {
  if (message?.source !== 'cubis-about-editor' || !['load','save'].includes(message.type)) return null;
  const header = { source:'cubis-about-app', type:message.type };
  try {
    const [result, record] = await Promise.all([
      call(message), message.type === 'load' ? company().catch(() => null) : null,
    ]);
    return { ...header, ...result, ...(message.type === 'load' && { company:details(record) }) };
  } catch {
    return { ...header, error:'Editorul nu este disponibil. Redeschide aplicația și încearcă din nou.' };
  }
}
module.exports = { html, request, respond };
