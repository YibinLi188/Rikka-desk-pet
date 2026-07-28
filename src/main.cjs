const { app, BrowserWindow, Menu, Tray, ipcMain, nativeImage, screen } = require('electron');
const path = require('path');
const fs = require('fs');

let win;
let hitWin;
let tray;
let dragStart = null;
let displayState = 'idle';
let reactionTimer;
let automationTimer;
let layoutSaveTimer;
let savedPosition;

const hitboxSize = { width: 44, height: 44 };

const settings = {
  state: 'idle',
  size: 'small',
  sizePx: 92,
  alwaysOnTop: true,
  autoSwitch: false,
  dayNight: true
};

const stateMeta = require('./assets/states.json');
const sizeOptions = {
  small: 92,
  medium: 120,
  large: 154
};

const captureMode = Boolean(process.env.PET_CAPTURE);
const baseSize = {
  width: Number(process.env.PET_WIDTH || 56),
  height: Number(process.env.PET_HEIGHT || 92)
};

function icon() {
  return nativeImage.createFromPath(path.join(__dirname, 'assets', 'app-icon.png'));
}

function layoutPath() {
  return path.join(app.getPath('userData'), 'desktop-pet-layout.json');
}

function loadSavedLayout() {
  try {
    const layout = JSON.parse(fs.readFileSync(layoutPath(), 'utf8'));
    if (sizeOptions[layout.size]) {
      settings.size = layout.size;
      settings.sizePx = sizeOptions[layout.size];
    }
    if (Number.isFinite(layout.x) && Number.isFinite(layout.y)) {
      savedPosition = { x: layout.x, y: layout.y };
    }
  } catch {
    // A missing or malformed preference file simply uses the default layout.
  }
}

function queueLayoutSave() {
  if (captureMode) return;
  clearTimeout(layoutSaveTimer);
  layoutSaveTimer = setTimeout(() => {
    if (!win || win.isDestroyed()) return;
    const bounds = win.getBounds();
    try {
      fs.mkdirSync(path.dirname(layoutPath()), { recursive: true });
      fs.writeFileSync(layoutPath(), JSON.stringify({
        size: settings.size,
        x: bounds.x,
        y: bounds.y
      }));
    } catch {
      // Layout preferences are optional; failure to write must not stop the pet.
    }
  }, 180);
}

function showMenu() {
  Menu.buildFromTemplate([
    { label: '找回桌宠', click: restorePetPosition },
    { type: 'separator' },
    {
      label: '状态',
      submenu: [
        { label: '待机', type: 'radio', checked: settings.state === 'idle', click: () => setState('idle') },
        { label: '吃饭', type: 'radio', checked: settings.state === 'eat', click: () => setState('eat') },
        { label: '发呆', type: 'radio', checked: settings.state === 'daydream', click: () => setState('daydream') },
        { label: '睡觉', type: 'radio', checked: settings.state === 'sleep', click: () => setState('sleep') },
        { label: '神游', type: 'radio', checked: settings.state === 'astral', click: () => setState('astral') },
        { label: '晕倒', type: 'radio', checked: settings.state === 'dizzy', click: () => setState('dizzy') },
        { label: '害羞', type: 'radio', checked: settings.state === 'shy', click: () => setState('shy') },
        { label: '惊讶', type: 'radio', checked: settings.state === 'surprise', click: () => setState('surprise') },
        { label: '生气', type: 'radio', checked: settings.state === 'angry', click: () => setState('angry') },
        { label: '伤心', type: 'radio', checked: settings.state === 'sad', click: () => setState('sad') }
      ]
    },
    {
      label: '大小',
      submenu: [
        { label: '小', type: 'radio', checked: settings.size === 'small', click: () => setSize('small') },
        { label: '中', type: 'radio', checked: settings.size === 'medium', click: () => setSize('medium') },
        { label: '大', type: 'radio', checked: settings.size === 'large', click: () => setSize('large') }
      ]
    },
    { type: 'separator' },
    { label: '自动状态切换', type: 'checkbox', checked: settings.autoSwitch, click: item => {
      settings.autoSwitch = item.checked;
      configureAutomation({ immediate: item.checked });
    } },
    { label: '昼夜联动', type: 'checkbox', checked: settings.dayNight, click: item => {
      settings.dayNight = item.checked;
      syncDayNight();
    } },
    { type: 'separator' },
    { label: '置顶', type: 'checkbox', checked: settings.alwaysOnTop, click: item => {
      settings.alwaysOnTop = item.checked;
      win?.setAlwaysOnTop(item.checked, item.checked ? 'screen-saver' : 'normal');
      hitWin?.setAlwaysOnTop(item.checked, item.checked ? 'screen-saver' : 'normal');
    } },
    { type: 'separator' },
    { label: '退出', click: () => app.quit() }
  ]).popup({ window: win });
}

function clampPetPosition(x, y, size) {
  const display = screen.getDisplayNearestPoint({
    x: Math.round(x + size.width / 2),
    y: Math.round(y + size.height / 2)
  });
  const area = display.workArea;
  const maxX = Math.max(area.x, area.x + area.width - size.width);
  const maxY = Math.max(area.y, area.y + area.height - size.height);
  return {
    x: Math.min(Math.max(Math.round(x), area.x), maxX),
    y: Math.min(Math.max(Math.round(y), area.y), maxY)
  };
}

function setPetPosition(x, y) {
  if (!win) return;
  const [width, height] = win.getSize();
  const position = clampPetPosition(x, y, { width, height });
  win.setPosition(position.x, position.y, false);
  positionHitbox();
}

function restorePetPosition() {
  if (!win) return;
  const area = screen.getPrimaryDisplay().workArea;
  const [width, height] = win.getSize();
  const size = { width, height };
  setPetPosition(area.x + area.width - size.width - 40, area.y + area.height - size.height - 40);
  queueLayoutSave();
  win.showInactive();
  hitWin?.showInactive();
}

function positionHitbox() {
  if (!win || !hitWin || hitWin.isDestroyed()) return;
  const bounds = win.getBounds();
  const verticalAnchor = displayState === 'astral' ? 0.7 : 0.55;
  const x = Math.round(bounds.x + (bounds.width - hitboxSize.width) / 2);
  const y = Math.round(bounds.y + bounds.height * verticalAnchor - hitboxSize.height / 2);
  hitWin.setPosition(x, y, false);
}

function windowSizeFor(state = displayState, sizePx = settings.sizePx) {
  const meta = stateMeta[state] || stateMeta.idle;
  return {
    width: Math.round(sizePx * meta.width / meta.height),
    height: Math.round(sizePx)
  };
}

function applySettings({ keepBottom = true } = {}) {
  if (!win) return;
  const oldBounds = win.getBounds();
  const next = windowSizeFor();
  // Every pose is anchored to the same point on the desktop: bottom center.
  const anchorX = oldBounds.x + oldBounds.width / 2;
  const nextX = Math.round(anchorX - next.width / 2);
  const nextY = keepBottom ? oldBounds.y + oldBounds.height - next.height : oldBounds.y;
  win.setSize(next.width, next.height, false);
  setPetPosition(nextX, nextY);
  win.webContents.send('pet-settings', { ...settings, displayState });
  win.webContents.send('pet-state', displayState);
}

function setState(state) {
  clearTimeout(reactionTimer);
  settings.state = state;
  displayState = state;
  applySettings();
}

function showReaction(state, duration) {
  clearTimeout(reactionTimer);
  displayState = state;
  applySettings();
  reactionTimer = setTimeout(() => {
    displayState = settings.state;
    applySettings();
  }, duration);
}

function isNight() {
  const hour = new Date().getHours();
  return hour >= 22 || hour < 7;
}

function pickAutomaticState() {
  const daytimeStates = ['idle', 'eat', 'daydream', 'astral', 'dizzy', 'shy', 'surprise', 'angry', 'sad'];
  const nightStates = ['sleep', 'sleep', 'sleep', 'daydream', 'astral'];
  const candidates = isNight() ? nightStates : daytimeStates;
  const alternatives = candidates.filter(state => state !== settings.state);
  return alternatives[Math.floor(Math.random() * alternatives.length)] || 'idle';
}

function syncDayNight() {
  if (!settings.dayNight || settings.autoSwitch) return;
  if (isNight() && settings.state !== 'sleep') setState('sleep');
  if (!isNight() && settings.state === 'sleep') setState('idle');
}

function configureAutomation({ immediate = false } = {}) {
  clearInterval(automationTimer);
  if (settings.autoSwitch && immediate) setState(pickAutomaticState());
  else syncDayNight();
  automationTimer = setInterval(() => {
    if (settings.autoSwitch) setState(pickAutomaticState());
    else syncDayNight();
  }, 15_000);
}

function setSize(size) {
  settings.size = size;
  settings.sizePx = sizeOptions[size] || sizeOptions.small;
  applySettings();
  queueLayoutSave();
}

async function createWindow() {
  const display = screen.getPrimaryDisplay();
  win = new BrowserWindow({
    width: baseSize.width,
    height: baseSize.height,
    x: display.workArea.x + display.workArea.width - baseSize.width - 56,
    y: display.workArea.y + display.workArea.height - baseSize.height - 56,
    frame: false,
    transparent: true,
    icon: path.join(__dirname, 'assets', 'app-icon.ico'),
    backgroundColor: '#00000000',
    hasShadow: false,
    resizable: false,
    maximizable: false,
    minimizable: false,
    skipTaskbar: !captureMode,
    show: captureMode,
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false
    }
  });

  win.setMenu(null);
  win.setAlwaysOnTop(settings.alwaysOnTop, 'screen-saver');
  await win.loadFile(path.join(__dirname, 'index.html'));
  // The visible sprite never captures mouse input. A tiny separate hitbox handles interaction.
  win.setIgnoreMouseEvents(true);
  if (captureMode && process.env.PET_CAPTURE_STATE) {
    settings.state = process.env.PET_CAPTURE_STATE;
    displayState = settings.state;
  }
  applySettings({ keepBottom: false });
  if (savedPosition) setPetPosition(savedPosition.x, savedPosition.y);

  if (!captureMode) {
    await createHitWindow();
    positionHitbox();
    configureAutomation();
    win.showInactive();
    hitWin.showInactive();
    return;
  }

  await new Promise(resolve => setTimeout(resolve, 900));
  const stats = await win.webContents.executeJavaScript('window.__pixelPetStats()');
  const image = await win.capturePage();
  process.stdout.write(`${JSON.stringify(stats)}\n`);
  if (process.env.PET_CAPTURE_PATH) fs.writeFileSync(process.env.PET_CAPTURE_PATH, image.toPNG());
  if (tray) tray.destroy();
  win.destroy();
  app.quit();
}

async function createHitWindow() {
  hitWin = new BrowserWindow({
    width: hitboxSize.width,
    height: hitboxSize.height,
    frame: false,
    transparent: true,
    backgroundColor: '#00000000',
    hasShadow: false,
    resizable: false,
    maximizable: false,
    minimizable: false,
    skipTaskbar: true,
    focusable: false,
    show: false,
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false
    }
  });
  hitWin.setMenu(null);
  hitWin.setAlwaysOnTop(settings.alwaysOnTop, 'screen-saver');
  await hitWin.loadFile(path.join(__dirname, 'hitbox.html'));
}

ipcMain.on('drag-start', (_event, point) => {
  if (!win || !hitWin) return;
  dragStart = {
    x: point.x,
    y: point.y,
    petBounds: win.getBounds()
  };
});

ipcMain.on('drag-move', (_event, point) => {
  if (!win || !dragStart) return;
  setPetPosition(
    Math.round(dragStart.petBounds.x + point.x - dragStart.x),
    Math.round(dragStart.petBounds.y + point.y - dragStart.y)
  );
});

ipcMain.on('drag-end', () => {
  dragStart = null;
  queueLayoutSave();
});

ipcMain.on('pet-click', () => showReaction('confused', 2_800));
ipcMain.on('pet-double-click', () => showReaction('shy', 3_600));

ipcMain.on('show-menu', showMenu);

app.whenReady().then(async () => {
  loadSavedLayout();
  tray = new Tray(icon());
  tray.setToolTip('Pixel Rikka Pet');
  tray.on('click', () => {
    win?.showInactive();
    hitWin?.showInactive();
  });
  tray.on('right-click', showMenu);
  await createWindow();
});

app.on('window-all-closed', event => {
  if (captureMode) return;
  event.preventDefault();
});
