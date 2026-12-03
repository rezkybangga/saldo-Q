import { alerts } from './stores/alert.js';

export async function apiFetch(path, options = {}) {
  const {
    method = 'GET',
    body = null,
    isFormData = false,
    notifySuccess = false,
    notifyError = true,
    successTitle = 'Berhasil',
    errorTitle = 'Gagal',
  } = options;

  const headers = {};
  let payload = body;

  if (body && !isFormData && typeof body !== 'string') {
    headers['Content-Type'] = 'application/json';
    payload = JSON.stringify(body);
  }

  let res;
  let json = {};
  try {
    res = await fetch(path, {
      method,
      headers,
      credentials: 'include',
      body: method === 'GET' || method === 'HEAD' ? undefined : payload,
    });
    const text = await res.text();
    json = text ? JSON.parse(text) : {};
  } catch (err) {
    const msg = 'Tidak dapat terhubung ke server backend Golang.';
    if (notifyError) alerts.error(msg, errorTitle);
    throw new Error(msg);
  }

  if (!res.ok || json.success === false) {
    const msg = json.message || `Terjadi kesalahan (HTTP ${res.status})`;
    if (notifyError) alerts.error(msg, errorTitle);
    throw new Error(msg);
  }

  if (notifySuccess) {
    alerts.success(json.message || 'Operasi berhasil dijalankan!', successTitle);
  }

  return json.data;
}
