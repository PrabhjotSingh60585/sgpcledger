const fs = require('fs');
const path = require('path');
const sharp = require('sharp');

const rootDir = path.join(__dirname, '..');
const sourceIcon = fs.existsSync(path.join(rootDir, 'build', 'sgpc-ledger.png'))
  ? path.join(rootDir, 'build', 'sgpc-ledger.png')
  : path.join(rootDir, 'public', 'apple-touch-icon.png');

console.log('Generating official Android app launcher icons from:', sourceIcon);

const resDir = path.join(rootDir, 'android', 'app', 'src', 'main', 'res');

const iconSizes = [
  { folder: 'mipmap-mdpi', size: 48, fgSize: 108 },
  { folder: 'mipmap-hdpi', size: 72, fgSize: 162 },
  { folder: 'mipmap-xhdpi', size: 96, fgSize: 216 },
  { folder: 'mipmap-xxhdpi', size: 144, fgSize: 324 },
  { folder: 'mipmap-xxxhdpi', size: 192, fgSize: 432 },
];

async function generateLauncherIcons() {
  for (const item of iconSizes) {
    const targetFolder = path.join(resDir, item.folder);
    if (!fs.existsSync(targetFolder)) {
      fs.mkdirSync(targetFolder, { recursive: true });
    }

    // 1. Standard ic_launcher.png & ic_launcher_round.png
    await sharp(sourceIcon)
      .resize(item.size, item.size)
      .toFile(path.join(targetFolder, 'ic_launcher.png'));

    await sharp(sourceIcon)
      .resize(item.size, item.size)
      .toFile(path.join(targetFolder, 'ic_launcher_round.png'));

    // 2. Foreground adaptive ic_launcher_foreground.png
    await sharp(sourceIcon)
      .resize(item.fgSize, item.fgSize, { fit: 'contain', background: { r: 0, g: 0, b: 0, alpha: 0 } })
      .toFile(path.join(targetFolder, 'ic_launcher_foreground.png'));

    console.log(`Generated launcher icons for ${item.folder}`);
  }
}

const splashSizes = [
  { folder: 'drawable', width: 512, height: 512 },
  { folder: 'drawable-port-mdpi', width: 320, height: 480 },
  { folder: 'drawable-port-hdpi', width: 480, height: 800 },
  { folder: 'drawable-port-xhdpi', width: 720, height: 1280 },
  { folder: 'drawable-port-xxhdpi', width: 960, height: 1600 },
  { folder: 'drawable-port-xxxhdpi', width: 1280, height: 1920 },
  { folder: 'drawable-land-mdpi', width: 480, height: 320 },
  { folder: 'drawable-land-hdpi', width: 800, height: 480 },
  { folder: 'drawable-land-xhdpi', width: 1280, height: 720 },
  { folder: 'drawable-land-xxhdpi', width: 1600, height: 960 },
  { folder: 'drawable-land-xxxhdpi', width: 1920, height: 1280 },
];

async function generateSplashScreens() {
  for (const item of splashSizes) {
    const targetFolder = path.join(resDir, item.folder);
    if (!fs.existsSync(targetFolder)) {
      fs.mkdirSync(targetFolder, { recursive: true });
    }

    const iconWidth = Math.round(Math.min(item.width, item.height) * 0.4);

    const resizedLogo = await sharp(sourceIcon)
      .resize(iconWidth, iconWidth, { fit: 'contain' })
      .toBuffer();

    await sharp({
      create: {
        width: item.width,
        height: item.height,
        channels: 4,
        background: { r: 0, g: 23, b: 31, alpha: 1 }, // #00171f dark theme background
      },
    })
      .composite([{ input: resizedLogo, gravity: 'center' }])
      .png()
      .toFile(path.join(targetFolder, 'splash.png'));

    console.log(`Generated splash screen for ${item.folder}`);
  }
}

async function run() {
  try {
    await generateLauncherIcons();
    await generateSplashScreens();
    console.log('SUCCESS: All Android launcher icons and splash screens updated with official SGPC web app logo!');
  } catch (err) {
    console.error('Error generating icons:', err);
  }
}

run();
