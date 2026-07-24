const hitbox = document.querySelector('#hitbox');
let dragPointer = null;
let moved = false;
let clickTimer;

hitbox.addEventListener('pointerdown', event => {
  if (event.button !== 0) return;
  dragPointer = { x: event.screenX, y: event.screenY };
  moved = false;
  hitbox.setPointerCapture(event.pointerId);
  window.petDesktop?.dragStart(dragPointer);
});

hitbox.addEventListener('pointermove', event => {
  if (!dragPointer) return;
  if (Math.hypot(event.screenX - dragPointer.x, event.screenY - dragPointer.y) > 4) moved = true;
  window.petDesktop?.dragMove({ x: event.screenX, y: event.screenY });
});

function endDrag() {
  const wasClick = dragPointer && !moved;
  dragPointer = null;
  window.petDesktop?.dragEnd();
  if (!wasClick) return;
  if (clickTimer) {
    clearTimeout(clickTimer);
    clickTimer = null;
    window.petDesktop?.petDoubleClick();
    return;
  }
  clickTimer = setTimeout(() => {
    clickTimer = null;
    window.petDesktop?.petClick();
  }, 220);
}

hitbox.addEventListener('pointerup', endDrag);
hitbox.addEventListener('pointercancel', endDrag);

window.addEventListener('contextmenu', event => {
  event.preventDefault();
  window.petDesktop?.showMenu();
});
