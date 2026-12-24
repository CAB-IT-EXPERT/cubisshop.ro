// Keep validation in sync with companyWhatsAppNumber() in shop-api/api.php.
function phoneNumber(value) {
  const phone = String(value || '').trim();
  if (!/^\+?[0-9 .()-]+$/.test(phone)) return '';
  let number = phone.replace(/\D/g, '');
  if (number.startsWith('00')) number = number.slice(2);
  else if (!phone.startsWith('+') && /^0?[237]\d{8}$/.test(number)) number = '40' + number.replace(/^0/, '');
  return /^[1-9]\d{7,14}$/.test(number) ? number : '';
}
function validPhone(value) { return !!phoneNumber(value); }

function display(company) {
  const phone = (company?.phone || '').trim();
  const available = !!company?.id && validPhone(phone);
  return {
    id: company?.id || 0, phone, available,
    enabled: available && !!company.whatsapp_enabled,
    reason: available ? '' : phone
      ? 'Corectează numărul de telefon în Datele firmei înainte de activare.'
      : 'Adaugă un număr de telefon în Datele firmei înainte de activare.',
  };
}

// updateCompanySettings is a full PUT. Read the latest company before saving
// and never point the button at a different number without showing it first.
function createSettings(api, render) {
  let current = null;
  let pending = null;
  let revision = 0;
  let disposed = false;
  async function run(toggle) {
    // A user click takes priority over an automatic refresh already in flight.
    if (disposed || pending === 'save' || (toggle ? !current?.available : pending)) return;
    const request = ++revision;
    pending = toggle ? 'save' : 'refresh';
    if (toggle || !current) render(current, true, '');
    let error = '';
    try {
      const company = await api.getCompanySettings();
      if (disposed || request !== revision) return;
      const fresh = display(company);
      if (toggle) {
        const enabled = !current.enabled;
        if (fresh.id !== current.id || fresh.phone !== current.phone) {
          error = 'Datele firmei s-au schimbat. Verifică numărul și încearcă din nou.';
        } else if (fresh.enabled !== enabled) {
          const saved = await api.updateCompanySettings(fresh.id, { ...company, whatsapp_enabled: enabled });
          current = display(saved);
          if (current.id !== fresh.id || current.enabled !== enabled) {
            throw new Error('Modificarea nu a fost confirmată. Reîncarcă setările.');
          }
          return;
        }
      }
      current = fresh;
    } catch (reason) {
      error = reason?.message || 'Nu am putut sincroniza setarea. Încearcă din nou.';
    } finally {
      if (request === revision) {
        pending = null;
        if (!disposed) render(current, false, error);
      }
    }
  }
  return { refresh: () => run(false), toggle: () => run(true), dispose: () => { disposed = true; } };
}

const logoPath = 'M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.198.297-.767.966-.94 1.164-.173.198-.347.223-.644.074-.297-.149-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.009-.371-.011-.57-.011s-.52.074-.792.372c-.272.297-1.04 1.016-1.04 2.479s1.065 2.876 1.213 3.074c.149.198 2.095 3.2 5.076 4.487.709.306 1.262.489 1.694.626.712.227 1.36.195 1.871.118.57-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 0 1-5.031-1.378l-.361-.214-3.741.981.998-3.646-.235-.374a9.86 9.86 0 0 1-1.51-5.26c.001-5.45 4.436-9.894 9.891-9.894 2.641 0 5.124 1.03 6.99 2.898a9.825 9.825 0 0 1 2.9 6.994c-.003 5.45-4.447 9.893-9.897 9.893m8.413-18.297A11.815 11.815 0 0 0 12.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.3-1.654a11.88 11.88 0 0 0 5.69 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 0 0-3.481-8.413Z';

module.exports = { createSettings, validPhone, phoneNumber, logoPath };
