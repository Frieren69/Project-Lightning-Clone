export const GAMEPAD_BUTTONS = {
  A: 0,
  B: 1,
  X: 2,
  Y: 3,
  LB: 4,
  RB: 5,
  DPAD_UP: 12,
  DPAD_DOWN: 13,
  DPAD_LEFT: 14,
  DPAD_RIGHT: 15
};

export function getControllerLayout(idString = '') {
  const lower = String(idString).toLowerCase();
  const isPlayStation =
    lower.includes('dualsense') ||
    lower.includes('dualshock') ||
    lower.includes('054c') ||
    lower.includes('sony');

  return {
    type: isPlayStation ? 'playstation' : 'xbox',
    labels: isPlayStation
      ? { accept: '✕', back: '○', prevTab: 'L1', nextTab: 'R1' }
      : { accept: 'A', back: 'B', prevTab: 'LB', nextTab: 'RB' }
  };
}
