import sharp from 'sharp';

const formats = { jpeg: 'image/jpeg', png: 'image/png', webp: 'image/webp' };

/**
 * Checks the real file content (not the name or declared type) and re-encodes it.
 * sharp drops all metadata on output, including EXIF and GPS; rotate() applies orientation first.
 */
export async function cleanImage(buffer) {
  const image = sharp(buffer, { limitInputPixels: 50_000_000 });
  const { format } = await image.metadata();
  if (!formats[format]) throw new Error('unsupported image');
  const { data, info } = await image.rotate().toFormat(format, format === 'png' ? {} : { quality: 90 })
    .toBuffer({ resolveWithObject: true });
  return { data, mime: formats[format], ext: format, width: info.width, height: info.height };
}
