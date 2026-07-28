const pet = document.querySelector('#pet');
const mood = document.querySelector('#mood');
const stateSources = {
  idle: './assets/idle.png',
  eat: './assets/eat.png',
  daydream: './assets/daydream.png',
  sleep: './assets/sleep.png',
  astral: './assets/astral.png',
  dizzy: './assets/dizzy.png',
  confused: './assets/confused.png',
  shy: './assets/shy.png',
  surprise: './assets/surprise.png',
  angry: './assets/angry.png',
  sad: './assets/sad.png'
};

let dragPointer = null;
let currentState = 'idle';
let moodTimer;

function applyState(state) {
  currentState = state;
  document.body.dataset.state = state;
  pet.src = stateSources[state] || stateSources.idle;
  scheduleMood();
}

function scheduleMood() {
  clearTimeout(moodTimer);
  mood.classList.remove('visible');
  const delay = 18_000 + Math.round(Math.random() * 22_000);
  moodTimer = setTimeout(() => {
    if (currentState === 'idle' || currentState === 'daydream') {
      mood.textContent = ['...', '!', '?'][Math.floor(Math.random() * 3)];
      mood.classList.add('visible');
      setTimeout(() => mood.classList.remove('visible'), 2_400);
    }
    scheduleMood();
  }, delay);
}

function applySettings(settings) {
  const normalHeight = settings.sizePx || 92;
  const sleepHeight = normalHeight;
  document.documentElement.style.setProperty('--pet-height', `${normalHeight}px`);
  document.documentElement.style.setProperty('--pet-sleep-height', `${sleepHeight}px`);
}

pet.addEventListener('pointerdown', event => {
  if (event.button !== 0) return;
  dragPointer = { x: event.screenX, y: event.screenY };
  pet.setPointerCapture(event.pointerId);
  window.petDesktop?.dragStart({ x: event.screenX, y: event.screenY });
});

pet.addEventListener('pointermove', event => {
  if (!dragPointer) return;
  window.petDesktop?.dragMove({ x: event.screenX, y: event.screenY });
});

pet.addEventListener('pointerup', () => {
  dragPointer = null;
  window.petDesktop?.dragEnd();
});

window.addEventListener('contextmenu', event => {
  event.preventDefault();
  window.petDesktop?.showMenu();
});

window.petDesktop?.onState(applyState);
window.petDesktop?.onSettings(applySettings);

window.__pixelPetStats = async () => {
  if (!pet.complete) {
    await new Promise(resolve => pet.addEventListener('load', resolve, { once: true }));
  }

  const canvas = document.createElement('canvas');
  canvas.width = pet.naturalWidth;
  canvas.height = pet.naturalHeight;
  const ctx = canvas.getContext('2d');
  ctx.drawImage(pet, 0, 0);
  const data = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
  let visible = 0;
  let semiTransparent = 0;

  for (let i = 0; i < data.length; i += 4) {
    const alpha = data[i + 3];
    if (alpha > 8) visible += 1;
    if (alpha > 8 && alpha < 248) semiTransparent += 1;
  }

  return {
    state: currentState,
    naturalWidth: pet.naturalWidth,
    naturalHeight: pet.naturalHeight,
    visiblePixels: visible,
    semiTransparentPixels: semiTransparent
  };
};
