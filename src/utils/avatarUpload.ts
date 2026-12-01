import type { SupabaseClient } from '@supabase/supabase-js';

const MAX_RAW_FILE_BYTES = 18 * 1024 * 1024; // 18 MB raw camera photo limit before client resize
const TARGET_AVATAR_PX = 384;

export interface ProcessedAvatarImage {
  blob: Blob;
  mimeType: 'image/webp' | 'image/jpeg';
  ext: 'webp' | 'jpg';
  dataUrl: string;
}

function loadHtmlImage(file: File): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const objectUrl = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(objectUrl);
      resolve(img);
    };
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      reject(
        new Error(
          'Formatul imaginii nu a putut fi citit. Alege o poză JPG, PNG sau WebP.'
        )
      );
    };
    img.src = objectUrl;
  });
}

function canvasToBlob(
  canvas: HTMLCanvasElement,
  mimeType: string,
  quality: number
): Promise<Blob | null> {
  return new Promise((resolve) => {
    canvas.toBlob((b) => resolve(b), mimeType, quality);
  });
}

function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () =>
      reject(new Error('Nu s-a putut genera previzualizarea imaginii.'));
    reader.readAsDataURL(blob);
  });
}

/**
 * Center-crops any portrait/landscape phone photo into a crisp 384x384 square
 * and compresses it to ~30-80 KB WebP (or JPEG fallback on older WebKit).
 */
export async function processAvatarImageFile(
  file: File
): Promise<ProcessedAvatarImage> {
  if (!file.type.startsWith('image/')) {
    throw new Error('Selectează un fișier imagine valid (JPG, PNG sau WebP).');
  }

  if (file.size > MAX_RAW_FILE_BYTES) {
    throw new Error('Imaginea este prea mare (maxim 18 MB înainte de compresie).');
  }

  const canvas = document.createElement('canvas');
  canvas.width = TARGET_AVATAR_PX;
  canvas.height = TARGET_AVATAR_PX;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Browserul nu suportă procesarea imaginilor.');
  }

  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';

  let drawn = false;
  if (typeof window.createImageBitmap === 'function') {
    try {
      const bitmap = await window.createImageBitmap(file);
      const minSide = Math.min(bitmap.width, bitmap.height);
      const sx = Math.floor((bitmap.width - minSide) / 2);
      const sy = Math.floor((bitmap.height - minSide) / 2);
      ctx.drawImage(
        bitmap,
        sx,
        sy,
        minSide,
        minSide,
        0,
        0,
        TARGET_AVATAR_PX,
        TARGET_AVATAR_PX
      );
      bitmap.close();
      drawn = true;
    } catch {
      drawn = false;
    }
  }

  if (!drawn) {
    const img = await loadHtmlImage(file);
    const width = img.naturalWidth || img.width;
    const height = img.naturalHeight || img.height;
    const minSide = Math.min(width, height);
    const sx = Math.floor((width - minSide) / 2);
    const sy = Math.floor((height - minSide) / 2);
    ctx.drawImage(
      img,
      sx,
      sy,
      minSide,
      minSide,
      0,
      0,
      TARGET_AVATAR_PX,
      TARGET_AVATAR_PX
    );
  }

  let blob = await canvasToBlob(canvas, 'image/webp', 0.86);
  let mimeType: 'image/webp' | 'image/jpeg' = 'image/webp';
  let ext: 'webp' | 'jpg' = 'webp';

  if (!blob || blob.type !== 'image/webp') {
    blob = await canvasToBlob(canvas, 'image/jpeg', 0.88);
    mimeType = 'image/jpeg';
    ext = 'jpg';
  }

  if (!blob) {
    throw new Error('Nu s-a putut comprima imaginea. Încearcă altă poză.');
  }

  const dataUrl = await blobToDataUrl(blob);

  return {
    blob,
    mimeType,
    ext,
    dataUrl,
  };
}

export async function uploadUserAvatarToSupabase(
  supabase: SupabaseClient,
  userId: string,
  file: File
): Promise<string> {
  const processed = await processAvatarImageFile(file);
  return uploadProcessedAvatarToSupabase(supabase, userId, processed);
}

export async function uploadProcessedAvatarToSupabase(
  supabase: SupabaseClient,
  userId: string,
  processed: ProcessedAvatarImage
): Promise<string> {
  const newFileName = `avatar-${Date.now()}.${processed.ext}`;
  const objectPath = `${userId}/${newFileName}`;

  const existingList = await supabase.storage.from('avatars').list(userId, {
    limit: 20,
  });

  const { error: uploadError } = await supabase.storage
    .from('avatars')
    .upload(objectPath, processed.blob, {
      contentType: processed.mimeType,
      cacheControl: '31536000',
      upsert: true,
    });

  if (uploadError) {
    throw new Error(
      uploadError.message || 'Nu s-a putut încărca poza în Supabase Storage.'
    );
  }

  if (existingList.data && existingList.data.length > 0) {
    const stalePaths = existingList.data
      .filter((item) => item.name && item.name !== newFileName)
      .map((item) => `${userId}/${item.name}`);
    if (stalePaths.length > 0) {
      await supabase.storage.from('avatars').remove(stalePaths);
    }
  }

  const { data } = supabase.storage.from('avatars').getPublicUrl(objectPath);
  return data.publicUrl;
}

export async function removeUserAvatarFromSupabase(
  supabase: SupabaseClient,
  userId: string
): Promise<void> {
  const existingList = await supabase.storage.from('avatars').list(userId, {
    limit: 20,
  });
  if (existingList.data && existingList.data.length > 0) {
    const paths = existingList.data
      .filter((item) => Boolean(item.name))
      .map((item) => `${userId}/${item.name}`);
    if (paths.length > 0) {
      await supabase.storage.from('avatars').remove(paths);
    }
  }
}
