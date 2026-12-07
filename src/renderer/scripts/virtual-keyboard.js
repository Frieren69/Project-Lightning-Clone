const KEY_ROWS = [
  ['1', '2', '3', '4', '5', '6', '7', '8', '9', '0'],
  ['q', 'w', 'e', 'r', 't', 'y', 'u', 'i', 'o', 'p'],
  ['a', 's', 'd', 'f', 'g', 'h', 'j', 'k', 'l'],
  ['z', 'x', 'c', 'v', 'b', 'n', 'm', '.', '-', '_']
];

export function openVirtualKeyboard(targetInput) {
  if (!targetInput) return;
  const existing = document.getElementById('virtual-keyboard-overlay');
  if (existing) existing.remove();

  const overlay = document.createElement('div');
  overlay.id = 'virtual-keyboard-overlay';
  overlay.className = 'vk-overlay';

  const board = document.createElement('div');
  board.className = 'vk-board';

  for (const row of KEY_ROWS) {
    const rowEl = document.createElement('div');
    rowEl.className = 'vk-row';
    for (const ch of row) {
      const keyBtn = document.createElement('button');
      keyBtn.type = 'button';
      keyBtn.className = 'vk-key';
      keyBtn.textContent = ch;
      keyBtn.addEventListener('click', () => {
        targetInput.value += ch;
        targetInput.dispatchEvent(new Event('input', { bubbles: true }));
      });
      rowEl.appendChild(keyBtn);
    }
    board.appendChild(rowEl);
  }

  const controls = document.createElement('div');
  controls.className = 'vk-row';

  const spaceBtn = document.createElement('button');
  spaceBtn.type = 'button';
  spaceBtn.className = 'vk-key vk-wide';
  spaceBtn.textContent = 'Space';
  spaceBtn.addEventListener('click', () => {
    targetInput.value += ' ';
    targetInput.dispatchEvent(new Event('input', { bubbles: true }));
  });

  const backBtn = document.createElement('button');
  backBtn.type = 'button';
  backBtn.className = 'vk-key';
  backBtn.textContent = '⌫';
  backBtn.addEventListener('click', () => {
    targetInput.value = targetInput.value.slice(0, -1);
    targetInput.dispatchEvent(new Event('input', { bubbles: true }));
  });

  const doneBtn = document.createElement('button');
  doneBtn.type = 'button';
  doneBtn.className = 'vk-key vk-done';
  doneBtn.textContent = 'Done';
  doneBtn.addEventListener('click', () => overlay.remove());

  controls.append(spaceBtn, backBtn, doneBtn);
  board.appendChild(controls);
  overlay.appendChild(board);
  document.body.appendChild(overlay);
}
