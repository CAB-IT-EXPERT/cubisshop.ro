const assert = require('node:assert/strict');
const { test } = require('node:test');
const { observeTextSelection } = require('../../shared/hero');

function field(start, end) {
  const input = Object.assign(new EventTarget(), {
    value: 'Un titlu',
    selectionStart: start,
    selectionEnd: end,
    ownerDocument: {},
    setSelectionRange(a, b) { this.selectionStart = a; this.selectionEnd = b; },
  });
  let displayed;
  const detach = observeTextSelection(input, () => {
    displayed = input.value.slice(input.selectionStart, input.selectionEnd);
  });
  function fire(name, x, detail = 1, timeStamp = 0) {
    const event = new Event(name);
    Object.defineProperty(event, 'timeStamp', {value:timeStamp});
    input.dispatchEvent(Object.assign(event, {button:0, clientX:x, clientY:12, detail}));
  }
  return { input, fire, detach, selected: () => displayed };
}

test('a touch past the text drops a retained selection before refreshing the toolbar', () => {
  const {input, fire, selected} = field(0, 8);
  fire('select', 0);
  assert.equal(selected(), 'Un titlu');
  fire('pointerdown', 210);
  fire('pointerup', 210);
  fire('click', 198); // Touch adjustment can shift the synthetic click.
  assert.equal(input.selectionStart, 8);
  assert.equal(selected(), '');
});

test('repeated clicks in the trailing space keep the caret at the end in Electron 28', () => {
  const {input, fire, selected} = field(8, 8);
  for (const count of [2, 3]) {
    fire('pointerdown', 240);
    input.setSelectionRange(count === 2 ? 3 : 0, 8);
    fire('click', 240, count);
    assert.equal(input.selectionStart, 8);
    assert.equal(selected(), '');
  }
});

test('preserve a word selected by double click, dragging or long press', () => {
  const {input, fire, selected, detach} = field(4, 4);
  input.ownerDocument.caretPositionFromPoint = x => ({
    offsetNode:input, offset:8, getClientRect:()=>({right:60, bottom:20}),
  });
  fire('pointerdown', 59);
  input.setSelectionRange(3, 8);
  fire('click', 59, 2);
  assert.equal(selected(), 'titlu');
  fire('pointerdown', 20);
  fire('pointermove', 150);
  fire('click', 150);
  assert.equal(selected(), 'titlu');
  fire('pointerdown', 60);
  fire('click', 60, 1, 650);
  assert.equal(selected(), 'titlu');
  detach();
  fire('pointerdown', 200);
  fire('click', 200);
  assert.equal(input.selectionStart, 3);
});
