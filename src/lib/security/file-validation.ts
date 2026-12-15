export const MAX_VOUCHER_SIZE_BYTES = 5 * 1024 * 1024; // 5 MB

export type AllowedVoucherMime =
  | 'image/jpeg'
  | 'image/png'
  | 'image/webp'
  | 'application/pdf';

const EXTENSION_BY_MIME: Record<AllowedVoucherMime, string[]> = {
  'image/jpeg': ['jpg', 'jpeg'],
  'image/png': ['png'],
  'image/webp': ['webp'],
  'application/pdf': ['pdf'],
};

const CANONICAL_EXT: Record<AllowedVoucherMime, string> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
  'application/pdf': 'pdf',
};

/**
 * Detecta el tipo MIME real inspeccionando la firma binaria (magic bytes).
 * Nunca confía en el Content-Type ni en la extensión declarada por el navegador.
 */
export function detectMimeFromMagicBytes(buffer: Uint8Array): AllowedVoucherMime | null {
  if (buffer.length < 12) return null;

  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47 &&
    buffer[4] === 0x0d &&
    buffer[5] === 0x0a &&
    buffer[6] === 0x1a &&
    buffer[7] === 0x0a
  ) {
    return 'image/png';
  }

  // JPEG: FF D8 FF
  if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    return 'image/jpeg';
  }

  // PDF: %PDF- (25 50 44 46 2D)
  if (
    buffer[0] === 0x25 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x44 &&
    buffer[3] === 0x46 &&
    buffer[4] === 0x2d
  ) {
    return 'application/pdf';
  }

  // WEBP: RIFF....WEBP
  if (
    buffer[0] === 0x52 &&
    buffer[1] === 0x49 &&
    buffer[2] === 0x46 &&
    buffer[3] === 0x46 &&
    buffer[8] === 0x57 &&
    buffer[9] === 0x45 &&
    buffer[10] === 0x42 &&
    buffer[11] === 0x50
  ) {
    return 'image/webp';
  }

  return null;
}

export interface VoucherValidationResult {
  valid: boolean;
  error?: string;
  detectedMime?: AllowedVoucherMime;
  canonicalExtension?: string;
}

export function validateVoucherFile(
  buffer: Uint8Array,
  originalFileName: string,
  declaredMime?: string
): VoucherValidationResult {
  if (!buffer || buffer.length === 0) {
    return { valid: false, error: 'El archivo del comprobante está vacío.' };
  }

  if (buffer.length > MAX_VOUCHER_SIZE_BYTES) {
    return {
      valid: false,
      error: 'El comprobante excede el límite máximo permitido de 5 MB.',
    };
  }

  const detectedMime = detectMimeFromMagicBytes(buffer);
  if (!detectedMime) {
    return {
      valid: false,
      error: 'Formato de archivo no permitido. Sube una imagen JPG, PNG, WEBP o un archivo PDF válido.',
    };
  }

  const ext = originalFileName.split('.').pop()?.toLowerCase() ?? '';
  if (ext && !EXTENSION_BY_MIME[detectedMime].includes(ext)) {
    return {
      valid: false,
      error: 'La extensión del archivo no coincide con su contenido real.',
    };
  }

  if (
    declaredMime &&
    declaredMime !== 'application/octet-stream' &&
    declaredMime.toLowerCase() !== detectedMime
  ) {
    return {
      valid: false,
      error: 'El tipo de archivo declarado no coincide con el archivo real.',
    };
  }

  return {
    valid: true,
    detectedMime,
    canonicalExtension: CANONICAL_EXT[detectedMime],
  };
}
