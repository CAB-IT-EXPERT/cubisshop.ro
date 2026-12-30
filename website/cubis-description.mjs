// Shared by the storefront, Electron and the product editor's WebView.
// Work in an inert template. Never insert unfiltered clipboard HTML.
export function formatDescription(html, mode = "cubis") {
  const template = document.createElement("template");
  template.innerHTML = html || "";
  const root = template.content;
  const headings = [...root.querySelectorAll("h1,h2,h3,h4,h5,h6")];
  // Some older descriptions wrap every line, including lists, in a large
  // heading with a second, smaller font size inside. Keep authored headings.
  const imported = headings.filter(node => node.style.fontFamily && node.style.fontSize && node.querySelector("span[style*='font-size']"));
  const repeated = imported.length > 1 && imported.length >= headings.length * .75;
  if (mode === "display" && !repeated) return html;
  const keepStyles = mode === "source";
  const allowed = new Set("p br div span strong b em i u s ul ol li h2 h3 h4 blockquote a table thead tbody tr th td hr figure figcaption img".split(" "));
  root.querySelectorAll("script,style,iframe,object,embed,svg,math,noscript,meta,link,button,input,textarea,select,[data-rich-editor-ui]").forEach(node => node.remove());
  const changeTag = (node, tag) => {
    const replacement = document.createElement(tag);
    replacement.append(...node.childNodes);
    node.replaceWith(replacement);
    return replacement;
  };
  for (let node of [...root.querySelectorAll("*")]) {
    const style = node.style;
    const href = node.getAttribute("href")?.trim() || "";
    const src = node.getAttribute("src")?.trim() || "";
    const alt = node.getAttribute("alt") || "";
    const width = style.width || node.getAttribute("width") || "";
    const { color, fontSize, fontStyle, fontWeight, textDecorationLine, textAlign } = style;
    if (!keepStyles && repeated && imported.includes(node)) {
      const complex = node.querySelector("ul,ol,table,div,figure");
      const title = node === imported[0] && !complex && node.textContent.length <= 160;
      node = changeTag(node, title ? "h2" : complex ? "div" : "p");
      if (node.lastElementChild?.matches("br") && node.lastChild === node.lastElementChild) node.lastElementChild.remove();
    } else if (node.matches("h1,h5,h6,font,strike")) {
      node = changeTag(node, { h1: "h2", h5: "h4", h6: "h4", font: "span", strike: "s" }[node.localName]);
    }
    const tag = node.localName;
    if (!allowed.has(tag)) {
      node.replaceWith(...node.childNodes);
      continue;
    }
    for (const attr of [...node.attributes]) node.removeAttribute(attr.name);
    if (tag === "img") {
      if (!/^(https:\/\/|\/(?!\/))/i.test(src)) { node.remove(); continue; }
      node.setAttribute("src", src);
      node.alt = alt;
    }
    if (tag === "figure") node.setAttribute("data-rich-image", "");
    if ((tag === "figure" || tag === "img") && /^\d{1,3}(\.\d+)?%$/.test(width)) {
      node.style.width = Math.min(100, Math.max(24, parseFloat(width))) + "%";
    }
    if (tag === "a" && /^(https?:\/\/|mailto:|tel:|\/(?!\/)|#)/i.test(href)) {
      node.setAttribute("href", href);
      node.rel = "noopener noreferrer";
    }
    if (/^(bold|[6-9]00)$/.test(fontWeight)) node.style.fontWeight = "700";
    if (fontStyle === "italic") node.style.fontStyle = "italic";
    if (/^(underline|line-through)$/.test(textDecorationLine)) node.style.textDecoration = textDecorationLine;
    if (keepStyles) {
      if (/^rgba?\([\d.,%\s]+\)$/i.test(color)) node.style.color = color;
      if (/^(left|right|center|justify)$/.test(textAlign)) node.style.textAlign = textAlign;
      if (/^\d+(\.\d+)?(px|pt)$/.test(fontSize)) {
        const size = parseFloat(fontSize) * (fontSize.endsWith("pt") ? 4/3 : 1);
        node.style.fontSize = Math.max(12, Math.min(36, Math.round(size))) + "px";
      }
    }
    if (!keepStyles && repeated && tag === "p" && node.textContent.trim().endsWith(":") && !node.querySelector("img,br")) {
      const strong = document.createElement("strong");
      strong.append(...node.childNodes);
      node.append(strong);
    }
    if (tag === "span" && !node.attributes.length) node.replaceWith(...node.childNodes);
  }
  for (const li of root.querySelectorAll("li")) {
    if (li.firstChild?.nodeType === 3) li.firstChild.data = li.firstChild.data.trimStart();
  }
  return template.innerHTML.trim();
}

export function pasteDescription(event, mode) {
  const clipboard = event.clipboardData;
  const html = clipboard?.getData("text/html");
  if (!html) return false;
  const clean = formatDescription(html, mode);
  if (!clean) {
    if (clipboard.files?.length) return false;
    event.preventDefault();
    const text = clipboard.getData("text/plain");
    if (text) document.execCommand("insertText", false, text);
    return true;
  }
  const holder = document.createElement("template");
  holder.innerHTML = clean;
  // A copied picture may also include a full-resolution file. Keep using
  // the existing image upload flow for a picture without surrounding text.
  if (!holder.content.textContent.trim() && clipboard.files?.length) return false;
  event.preventDefault();
  document.execCommand("insertHTML", false, clean);
  return true;
}

export function uniformDescription(editor, html) {
  const clean = formatDescription(html);
  if (!clean || clean === html) return;
  // A protected figure at either edge can remain outside Chromium's
  // replacement range and end up duplicated. The editor restores handles on input.
  editor.querySelectorAll("[contenteditable=false]").forEach(node => node.removeAttribute("contenteditable"));
  editor.focus();
  // Otherwise Chromium can wrap the entire replacement in the first
  // imported heading, reintroducing its old font and line height.
  const start = document.createElement("br");
  start.dataset.richEditorUi = "start";
  const end = start.cloneNode();
  editor.prepend(start);
  editor.append(end);
  const range = document.createRange();
  range.selectNodeContents(editor);
  const selection = document.getSelection();
  selection.removeAllRanges();
  selection.addRange(range);
  // Keep the edit in the browser's undo stack.
  if (!document.execCommand("insertHTML", false, clean)) {
    start.remove();
    end.remove();
  }
}
