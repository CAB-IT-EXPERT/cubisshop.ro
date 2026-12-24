window.mountFloatingDevices = function (host, onChoose) {
  const symbols = {
    desktop: '<rect x="2" y="3" width="20" height="14" rx="3"/><path d="M12 17v4m-5 0h10"/>',
    mobile: '<rect x="5.5" y="2" width="13" height="20" rx="3"/><path d="M11 18.5h2"/>',
    both: '<rect x="14" y="9" width="8" height="13" rx="2"/><path d="M10 16H4q-2 0-2-2V5q0-2 2-2h14q2 0 2 2v1M8 16v4m-3 0h6"/>',
  };
  const group = document.createElement('div');
  group.setAttribute('role', 'group');
  group.setAttribute('aria-label', 'Dispozitive cu buton flotant');
  const label = document.createElement('span');
  label.className = 'phone-option-label';
  label.textContent = 'Dispozitive cu buton flotant';
  host.append(label, group);
  const buttons = Object.entries(window.cubisPhone.devices).map(([key, text]) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.dataset.device = key;
    button.innerHTML = '<svg aria-hidden="true" viewBox="0 0 24 24">' + symbols[key] + '</svg>' + text;
    button.onclick = () => onChoose(key);
    group.append(button);
    return { key, button };
  });
  return (selected, locked) => {
    host.hidden = !selected;
    buttons.forEach(({ key, button }) => {
      button.disabled = locked;
      button.setAttribute('aria-pressed', String(key === selected));
    });
  };
};

// The phone editor saves its draft, WhatsApp saves each change immediately.
window.mountFloatingPages = function (host, onToggle) {
  const { pages } = window.cubisPhone;
  const buttons = pages.map(({ key, name, path, label }) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'phone-switch';
    button.dataset.page = key;
    button.setAttribute('role', 'switch');
    button.setAttribute('aria-label', label);
    button.disabled = true;
    button.innerHTML = '<svg aria-hidden="true" viewBox="0 0 24 24"><path d="' + path +
      '"/></svg><span>' + name + '</span><i aria-hidden="true"></i>';
    button.onclick = () => onToggle(key);
    host.append(button);
    return { key, button };
  });
  return (values, locked, active) => {
    host.hidden = !values;
    if (!values) return;
    host.querySelector('small').textContent = active
      ? pages.filter(({ key }) => values[key]).length + ' din ' + pages.length
      : 'Buton inactiv';
    buttons.forEach(({ key, button }) => {
      button.disabled = locked;
      button.setAttribute('aria-checked', String(values[key]));
    });
  };
};
