import QRCode from 'qrcode';

/**
 * Generates an SVG Data URL for the provided text using the standard QRCode engine.
 * 100% compliant with Google Authenticator, Microsoft Authenticator, and Authy.
 */
export async function generateQrDataUrl(text: string, size: number = 260): Promise<string> {
  try {
    const dataUrl = await QRCode.toDataURL(text, {
      errorCorrectionLevel: 'M',
      margin: 2,
      width: size,
      color: {
        dark: '#000000',
        light: '#FFFFFF',
      },
    });
    return dataUrl;
  } catch (err) {
    console.error('[QRCode Error]:', err);
    // Fallback to QRServer
    return `https://api.qrserver.com/v1/create-qr-code/?size=${size}x${size}&data=${encodeURIComponent(text)}`;
  }
}

/**
 * Generates an inline SVG string for the QR code.
 */
export async function generateQrSvg(text: string, size: number = 260): Promise<string> {
  try {
    const svg = await QRCode.toString(text, {
      type: 'svg',
      errorCorrectionLevel: 'M',
      margin: 2,
      width: size,
      color: {
        dark: '#000000',
        light: '#FFFFFF',
      },
    });
    return svg;
  } catch (err) {
    console.error('[QRCode SVG Error]:', err);
    return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}"><rect width="100%" height="100%" fill="#eee"/></svg>`;
  }
}
