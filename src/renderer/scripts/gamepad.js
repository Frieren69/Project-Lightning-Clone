import { GAMEPAD_BUTTONS, getControllerLayout } from './controllerLayout.js';

export function initGamepadNavigation({ onPrevTab, onNextTab, onBack }) {
  let lastButtons = [];
  let lastMoveAt = 0;

  const getFocusable = () =>
    Array.from(
      document.querySelectorAll(
        'button:not(:disabled), input:not(:disabled), select:not(:disabled), [tabindex="0"]'
      )
    ).filter((el) => el.offsetParent !== null);

  const moveFocus = (delta) => {
    const items = getFocusable();
    if (items.length === 0) return;
    const idx = items.indexOf(document.activeElement);
    const nextIdx = idx === -1 ? 0 : (idx + delta + items.length) % items.length;
    items[nextIdx].focus();
  };

  const applyHints = (idString) => {
    const layout = getControllerLayout(idString);
    const bumpers = document.querySelectorAll('.bumper-hint');
    if (bumpers[0]) bumpers[0].textContent = layout.labels.prevTab;
    if (bumpers[1]) bumpers[1].textContent = layout.labels.nextTab;
  };

  window.addEventListener('gamepadconnected', (e) => {
    applyHints(e.gamepad?.id || '');
  });

  if (window.api?.on) {
    window.api.on('mando-nativo-status', (status) => {
      if (status?.connected) {
        applyHints(status.product || 'DualSense');
      }
    });
  }

  const poll = () => {
    const pads = navigator.getGamepads ? navigator.getGamepads() : [];
    const pad = Array.from(pads || []).find(Boolean);
    if (pad) {
      const now = performance.now();
      const pressed = (idx) => Boolean(pad.buttons[idx]?.pressed);
      const justPressed = (idx) => pressed(idx) && !lastButtons[idx];

      if (justPressed(GAMEPAD_BUTTONS.LB) && onPrevTab) onPrevTab();
      if (justPressed(GAMEPAD_BUTTONS.RB) && onNextTab) onNextTab();
      if (justPressed(GAMEPAD_BUTTONS.A)) {
        if (document.activeElement && typeof document.activeElement.click === 'function') {
          document.activeElement.click();
        }
      }
      if (justPressed(GAMEPAD_BUTTONS.B) && onBack) onBack();

      if (now - lastMoveAt > 180) {
        const axisX = pad.axes[0] || 0;
        const axisY = pad.axes[1] || 0;
        if (pressed(GAMEPAD_BUTTONS.DPAD_RIGHT) || pressed(GAMEPAD_BUTTONS.DPAD_DOWN) || axisX > 0.6 || axisY > 0.6) {
          moveFocus(1);
          lastMoveAt = now;
        } else if (pressed(GAMEPAD_BUTTONS.DPAD_LEFT) || pressed(GAMEPAD_BUTTONS.DPAD_UP) || axisX < -0.6 || axisY < -0.6) {
          moveFocus(-1);
          lastMoveAt = now;
        }
      }

      lastButtons = pad.buttons.map((b) => Boolean(b?.pressed));
    }

    requestAnimationFrame(poll);
  };

  requestAnimationFrame(poll);
}
