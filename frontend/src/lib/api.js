let alertListener = null;

export function registerAlertHandler(fn) {
  alertListener = fn;
  return () => {
    if (alertListener === fn) alertListener = null;
  };
}

export function notifyAlert(type, message, title = '') {
  if (alertListener) {
    alertListener({
      id: `${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      type,
      title: title || (type === 'success' ? 'Berhasil' : type === 'error' ? 'Gagal' : 'Info'),
      message,
    });
  }
}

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
  } catch {
    const msg = 'Tidak dapat terhubung ke server backend Golang.';
    if (notifyError) notifyAlert('error', msg, errorTitle);
    throw new Error(msg);
  }

  if (!res.ok || json.success === false) {
    const msg = json.message || `Terjadi kesalahan (HTTP ${res.status})`;
    if (notifyError) notifyAlert('error', msg, errorTitle);
    throw new Error(msg);
  }

  if (notifySuccess) {
    notifyAlert('success', json.message || 'Operasi berhasil dijalankan!', successTitle);
  }

  return json.data;
}
