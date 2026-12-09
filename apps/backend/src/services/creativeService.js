import fs from 'node:fs/promises';
import path from 'node:path';

const ROOT_DIR = path.resolve(process.cwd(), '../..');
const BRAND_CONFIG_PATH = path.join(ROOT_DIR, 'assets/brand/brand-config.json');
const LOGO_PATH = path.join(ROOT_DIR, 'assets/brand/logo.svg');
const OUTPUT_DIR = path.join(ROOT_DIR, 'assets/images/generated');

const FORMAT_DIMENSIONS = {
  '1080x1080': { width: 1080, height: 1080 },
  '1080x1350': { width: 1080, height: 1350 },
  '1080x1920': { width: 1080, height: 1920 },
  '1200x630': { width: 1200, height: 630 }
};

function escapeXml(str = '') {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export async function generateBrandedCreative({
  title,
  subtitle = '',
  priceText = '',
  category = 'VISA',
  format = '1080x1080'
}) {
  const dims = FORMAT_DIMENSIONS[format] || FORMAT_DIMENSIONS['1080x1080'];
  const brand = JSON.parse(await fs.readFile(BRAND_CONFIG_PATH, 'utf8'));
  const logoSvg = await fs.readFile(LOGO_PATH, 'utf8');
  const logoInner = logoSvg.replace(/<svg[^>]*>|<\/svg>/g, '');

  await fs.mkdir(OUTPUT_DIR, { recursive: true });
  const fileName = `tripzee-${category.toLowerCase()}-${format}-${Date.now()}.svg`;
  const filePath = path.join(OUTPUT_DIR, fileName);

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${dims.width}" height="${dims.height}" viewBox="0 0 ${dims.width} ${dims.height}">
  <defs>
    <linearGradient id="bgGrad" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="${brand.colors.primaryDark}"/>
      <stop offset="100%" stop-color="${brand.colors.navyLight}"/>
    </linearGradient>
  </defs>
  <rect width="${dims.width}" height="${dims.height}" fill="url(#bgGrad)"/>
  <circle cx="${dims.width - 120}" cy="120" r="220" fill="${brand.colors.primaryBrand}" opacity="0.22"/>
  <circle cx="140" cy="${dims.height - 100}" r="180" fill="${brand.colors.coralAccent}" opacity="0.16"/>

  <!-- Official Tripzee Logo -->
  <g transform="translate(64, 56) scale(0.18)">
    ${logoInner}
  </g>
  <text x="176" y="114" fill="#FFFFFF" font-family="Unbounded, sans-serif" font-size="38" font-weight="800">TRIPZEE</text>

  <!-- Category Pill -->
  <rect x="64" y="${Math.round(dims.height * 0.28)}" width="240" height="48" rx="24" fill="${brand.colors.primaryAccent}"/>
  <text x="184" y="${Math.round(dims.height * 0.28) + 32}" text-anchor="middle" fill="${brand.colors.primaryDark}" font-family="Space Grotesk, sans-serif" font-size="22" font-weight="700">${escapeXml(category.toUpperCase())}</text>

  <!-- Main Headline -->
  <text x="64" y="${Math.round(dims.height * 0.42)}" fill="#FFFFFF" font-family="Unbounded, sans-serif" font-size="52" font-weight="700">${escapeXml(title.slice(0, 34))}</text>
  <text x="64" y="${Math.round(dims.height * 0.50)}" fill="${brand.colors.secondaryLilac}" font-family="Space Grotesk, sans-serif" font-size="30">${escapeXml(subtitle.slice(0, 56))}</text>

  ${priceText ? `
  <rect x="64" y="${Math.round(dims.height * 0.62)}" width="420" height="84" rx="16" fill="${brand.colors.primaryBrand}"/>
  <text x="96" y="${Math.round(dims.height * 0.62) + 54}" fill="#FFFFFF" font-family="Unbounded, sans-serif" font-size="36" font-weight="700">${escapeXml(priceText)}</text>
  ` : ''}

  <!-- Footer CTA -->
  <rect x="64" y="${dims.height - 120}" width="${dims.width - 128}" height="64" rx="14" fill="rgba(255,255,255,0.08)"/>
  <text x="96" y="${dims.height - 80}" fill="${brand.colors.primaryAccent}" font-family="Space Grotesk, sans-serif" font-size="24" font-weight="600">Message Tripzee • Mohammadpur, Dhaka</text>
</svg>`;

  await fs.writeFile(filePath, svg, 'utf8');
  return {
    filePath: `/assets/images/generated/${fileName}`,
    absolutePath: filePath,
    format,
    width: dims.width,
    height: dims.height
  };
}
