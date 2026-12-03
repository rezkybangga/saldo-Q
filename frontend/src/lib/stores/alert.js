import { writable } from 'svelte/store';

function createAlertStore() {
  const { subscribe, update } = writable([]);
  let counter = 0;

  function push(type, title, message, duration = 4200) {
    const id = ++counter;
    update((items) => [...items, { id, type, title, message, duration }]);
    if (duration > 0) {
      setTimeout(() => remove(id), duration);
    }
    return id;
  }

  function remove(id) {
    update((items) => items.filter((item) => item.id !== id));
  }

  return {
    subscribe,
    success: (message, title = 'Transaksi Berhasil') => push('success', title, message, 4200),
    error: (message, title = 'Transaksi Gagal') => push('error', title, message, 5500),
    info: (message, title = 'Informasi') => push('info', title, message, 3800),
    remove,
  };
}

export const alerts = createAlertStore();
