/**
 * Icon Generator for Ganasu Studio
 * Creates app icons for Windows, Mac, and Linux
 */

const sharp = require('sharp');
const path = require('path');
const fs = require('fs');

const resourcesDir = path.join(__dirname, '..', 'resources');

// Ensure resources directory exists
if (!fs.existsSync(resourcesDir)) {
  fs.mkdirSync(resourcesDir, { recursive: true });
}

// Create a simple gradient icon with "G" letter
async function createIcon() {
  const size = 512;

  // Create SVG with gradient background and "G" letter
  const svg = `
    <svg width="${size}" height="${size}" xmlns="http://www.w3.org/2000/svg">
      <defs>
        <linearGradient id="bg" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" style="stop-color:#667eea;stop-opacity:1" />
          <stop offset="100%" style="stop-color:#764ba2;stop-opacity:1" />
        </linearGradient>
      </defs>
      <rect width="${size}" height="${size}" rx="100" fill="url(#bg)"/>
      <text x="50%" y="58%" font-family="Arial, sans-serif" font-size="320"
            font-weight="bold" fill="white" text-anchor="middle">G</text>
    </svg>
  `;

  try {
    // Generate PNG (for Linux and as base)
    const pngPath = path.join(resourcesDir, 'icon.png');
    await sharp(Buffer.from(svg))
      .resize(512, 512)
      .png()
      .toFile(pngPath);
    console.log('Created: icon.png (512x512)');

    // Generate 256x256 PNG for ICO conversion
    const png256Path = path.join(resourcesDir, 'icon_256.png');
    await sharp(Buffer.from(svg))
      .resize(256, 256)
      .png()
      .toFile(png256Path);
    console.log('Created: icon_256.png (256x256)');

    // Try to create ICO using png-to-ico
    try {
      const pngToIco = require('png-to-ico');
      const icoBuffer = await pngToIco(png256Path);
      fs.writeFileSync(path.join(resourcesDir, 'icon.ico'), icoBuffer);
      console.log('Created: icon.ico (proper ICO format)');
    } catch (icoError) {
      console.warn('Warning: png-to-ico failed, trying alternative method...');
      // Fallback: create multi-size PNGs that electron-builder might handle
      const sizes = [16, 32, 48, 64, 128, 256];
      for (const s of sizes) {
        await sharp(Buffer.from(svg))
          .resize(s, s)
          .png()
          .toFile(path.join(resourcesDir, `icon_${s}.png`));
      }
      console.log('Created: Multiple PNG sizes for fallback');
    }

    // For Mac - create proper ICNS placeholder
    fs.copyFileSync(pngPath, path.join(resourcesDir, 'icon.icns'));
    console.log('Created: icon.icns (placeholder - electron-builder will convert)');

    console.log('\nAll icons generated successfully!');
    console.log('Location:', resourcesDir);

  } catch (error) {
    console.error('Error generating icons:', error);
    process.exit(1);
  }
}

createIcon();
