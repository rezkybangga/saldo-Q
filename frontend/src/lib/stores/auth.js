import { writable } from 'svelte/store';

export const currentUser = writable(null);
export const authChecked = writable(false);
export const companySettings = writable({
  company_name: 'PT Saldo-Q Nusantara',
  tagline: 'Solusi Bisnis, Akuntansi & Administrasi Terpadu',
  address: 'Jl. Merdeka No. 10, Jakarta Pusat',
  phone: '021-5550199',
  email: 'admin@saldo-q.local',
  website: 'https://saldo-q.local',
  npwp: '',
  bank_name: 'Bank BCA',
  bank_account: '1234567890',
  bank_holder: 'PT Saldo-Q Nusantara',
  city: 'Jakarta',
  leader_name: 'Administrator',
  leader_title: 'Direktur',
});
