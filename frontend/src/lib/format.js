export function formatRupiah(amount) {
  const num = Number(amount || 0);
  return new Intl.NumberFormat('id-ID', {
    style: 'currency',
    currency: 'IDR',
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  }).format(num);
}

export function formatNumberID(val, maxDecimals = 2) {
  const num = Number(val || 0);
  return new Intl.NumberFormat('id-ID', {
    minimumFractionDigits: 0,
    maximumFractionDigits: maxDecimals,
  }).format(num);
}

export function formatDateID(dateStr) {
  if (!dateStr) return '-';
  const d = new Date(dateStr);
  if (Number.isNaN(d.getTime())) return dateStr;
  return d.toLocaleDateString('id-ID', {
    day: '2-digit',
    month: 'long',
    year: 'numeric',
  });
}

export function todayISO() {
  return new Date().toISOString().slice(0, 10);
}

export function terbilang(nilai) {
  const angka = Math.floor(Math.abs(Number(nilai) || 0));
  if (angka === 0) return 'Nol Rupiah';
  const satuan = ['', 'Satu', 'Dua', 'Tiga', 'Empat', 'Lima', 'Enam', 'Tujuh', 'Delapan', 'Sembilan', 'Sepuluh', 'Sebelas'];

  function convert(n) {
    if (n < 12) return satuan[n];
    if (n < 20) return convert(n - 10) + ' Belas';
    if (n < 100) return convert(Math.floor(n / 10)) + ' Puluh ' + convert(n % 10);
    if (n < 200) return 'Seratus ' + convert(n % 100);
    if (n < 1000) return convert(Math.floor(n / 100)) + ' Ratus ' + convert(n % 100);
    if (n < 2000) return 'Seribu ' + convert(n % 1000);
    if (n < 1000000) return convert(Math.floor(n / 1000)) + ' Ribu ' + convert(n % 1000);
    if (n < 1000000000) return convert(Math.floor(n / 1000000)) + ' Juta ' + convert(n % 1000000);
    if (n < 1000000000000) return convert(Math.floor(n / 1000000000)) + ' Miliar ' + convert(n % 1000000000);
    return convert(Math.floor(n / 1000000000000)) + ' Triliun ' + convert(n % 1000000000000);
  }

  return convert(angka).replace(/\s+/g, ' ').trim() + ' Rupiah';
}

export function extractCoordsFromMapsUrl(url) {
  if (!url) return null;
  const match = url.match(/(?:@|[?&](?:q|ll|query)=)(-?\d+\.\d+),\s*(-?\d+\.\d+)/);
  if (match) {
    return {
      lat: parseFloat(match[1]),
      lng: parseFloat(match[2]),
    };
  }
  return null;
}

export async function compressReceiptImage(fileOrDataUrl, maxDim = 1280, quality = 0.78) {
  if (!fileOrDataUrl) return '';
  const dataUrl =
    typeof fileOrDataUrl === 'string'
      ? fileOrDataUrl
      : await new Promise((resolve, reject) => {
          const reader = new FileReader();
          reader.onload = () => resolve(String(reader.result || ''));
          reader.onerror = () => reject(new Error('Gagal membaca file gambar'));
          reader.readAsDataURL(fileOrDataUrl);
        });

  return await new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      let { width, height } = img;
      if (width > maxDim || height > maxDim) {
        const ratio = Math.min(maxDim / width, maxDim / height);
        width = Math.round(width * ratio);
        height = Math.round(height * ratio);
      }
      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext('2d');
      ctx.drawImage(img, 0, 0, width, height);
      resolve(canvas.toDataURL('image/jpeg', quality));
    };
    img.onerror = () => resolve(dataUrl);
    img.src = dataUrl;
  });
}

export function captureVideoFrameAsReceipt(videoEl, maxDim = 1280, quality = 0.82) {
  if (!videoEl || !videoEl.videoWidth || !videoEl.videoHeight) return '';
  let width = videoEl.videoWidth;
  let height = videoEl.videoHeight;
  if (width > maxDim || height > maxDim) {
    const ratio = Math.min(maxDim / width, maxDim / height);
    width = Math.round(width * ratio);
    height = Math.round(height * ratio);
  }
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  ctx.drawImage(videoEl, 0, 0, width, height);
  return canvas.toDataURL('image/jpeg', quality);
}

export function formatFileSize(bytes) {
  const n = Number(bytes || 0);
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${Math.round(n / 1024)} KB`;
  return `${(n / (1024 * 1024)).toFixed(2).replace('.', ',')} MB`;
}

export async function compressImageFile(file, { maxDim = 800, maxBytes = 350 * 1024 } = {}) {
  if (!file) return null;
  const originalSize = file.size || 0;

  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('File gambar tidak dapat dibaca. Pastikan format foto valid.'));
      el.src = objectUrl;
    });

    let width = img.naturalWidth || img.width;
    let height = img.naturalHeight || img.height;

    const needsResize = width > maxDim || height > maxDim;
    const needsShrink = originalSize > maxBytes;
    const isSupportedFormat = /\.(jpe?g|png|webp)$/i.test(file.name || '');

    if (!needsResize && !needsShrink && isSupportedFormat) {
      return {
        file,
        previewUrl: URL.createObjectURL(file),
        originalSize,
        compressedSize: originalSize,
        wasCompressed: false,
      };
    }

    if (needsResize) {
      const ratio = Math.min(maxDim / width, maxDim / height);
      width = Math.max(1, Math.round(width * ratio));
      height = Math.max(1, Math.round(height * ratio));
    }

    const renderToBlob = (w, h, q) =>
      new Promise((resolve, reject) => {
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, w, h);
        ctx.drawImage(img, 0, 0, w, h);
        canvas.toBlob(
          (b) => {
            if (b) resolve(b);
            else reject(new Error('Gagal mengompres foto'));
          },
          'image/jpeg',
          q
        );
      });

    let quality = 0.85;
    let blob = await renderToBlob(width, height, quality);

    for (let attempt = 0; attempt < 6 && blob.size > maxBytes; attempt++) {
      if (quality > 0.45) {
        quality = Number((quality - 0.12).toFixed(2));
      } else {
        width = Math.max(240, Math.round(width * 0.78));
        height = Math.max(240, Math.round(height * 0.78));
      }
      blob = await renderToBlob(width, height, quality);
    }

    const baseName = (file.name || 'avatar').replace(/\.[^.]+$/, '');
    const compressedFile = new File([blob], `${baseName}.jpg`, {
      type: 'image/jpeg',
      lastModified: Date.now(),
    });

    return {
      file: compressedFile,
      previewUrl: URL.createObjectURL(compressedFile),
      originalSize,
      compressedSize: compressedFile.size,
      wasCompressed: true,
    };
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}
