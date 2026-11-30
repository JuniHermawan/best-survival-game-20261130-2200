// Emberfall — input: keyboard and mouse, nothing else.
// One job: turn the browser's events into one clean object the game reads:
// the held keys, the mouse position in world coordinates, and clicks.

/**
 * Attach listeners to a canvas and return the live input state:
 *   keys — a Set of held KeyboardEvent.code values
 *   mouse — {x, y} in canvas pixels, and world {x, y} once the camera is known
 *   clicked — the latest click, consumed by the game loop each frame
 *   onKey — a hook the game sets for single-press actions (craft, eat, pause)
 */
export function createInput(canvas) {
  const input = {
    keys: new Set(),
    mouse: { x: 0, y: 0 },
    world: { x: 0, y: 0 },
    clicked: null,
    onKey: null,
    onClick: null,
  };

  window.addEventListener('keydown', (event) => {
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(event.code)) {
      event.preventDefault();
    }
    if (!event.repeat) {
      input.keys.add(event.code);
      if (input.onKey) input.onKey(event.code);
    }
  });
  window.addEventListener('keyup', (event) => {
    input.keys.delete(event.code);
  });
  window.addEventListener('blur', () => {
    input.keys.clear();
  });

  canvas.addEventListener('mousemove', (event) => {
    const rect = canvas.getBoundingClientRect();
    input.mouse.x = event.clientX - rect.left;
    input.mouse.y = event.clientY - rect.top;
  });
  canvas.addEventListener('mousedown', (event) => {
    const rect = canvas.getBoundingClientRect();
    input.mouse.x = event.clientX - rect.left;
    input.mouse.y = event.clientY - rect.top;
    input.clicked = { x: input.mouse.x, y: input.mouse.y, button: event.button };
    if (input.onClick) input.onClick(input.clicked);
  });
  // Losing the window clears held keys so the player never walks forever.
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) input.keys.clear();
  });

  return input;
}
