CREATE TABLE IF NOT EXISTS users (
    id BIGSERIAL PRIMARY KEY,
    username TEXT NOT NULL UNIQUE,
    email TEXT UNIQUE,
    password_hash TEXT,
    full_name TEXT NOT NULL,
    role TEXT NOT NULL DEFAULT 'administrator',
    status TEXT NOT NULL DEFAULT 'ACTIVE',
    allowed_menus TEXT NOT NULL DEFAULT '["dashboard","accounting","contacts","documents","gallery","esurat","structural"]',
    auth_provider TEXT NOT NULL DEFAULT 'local',
    google_id TEXT,
    avatar_url TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS structural_members (
    id BIGSERIAL PRIMARY KEY,
    full_name TEXT NOT NULL,
    position_type TEXT NOT NULL CHECK (position_type IN ('DIREKTUR', 'PEGAWAI')),
    position_title TEXT NOT NULL,
    nip TEXT NOT NULL DEFAULT '',
    phone TEXT NOT NULL DEFAULT '',
    email TEXT NOT NULL DEFAULT '',
    is_active INTEGER NOT NULL DEFAULT 1,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS company_settings (
    id INTEGER PRIMARY KEY CHECK (id = 1),
    company_name TEXT NOT NULL DEFAULT 'PT Saldo-Q Nusantara',
    tagline TEXT NOT NULL DEFAULT 'Solusi Bisnis, Akuntansi & Administrasi Terpadu',
    address TEXT NOT NULL DEFAULT 'Jl. Merdeka No. 10, Jakarta Pusat',
    phone TEXT NOT NULL DEFAULT '021-5550199',
    email TEXT NOT NULL DEFAULT 'admin@saldo-q.local',
    website TEXT NOT NULL DEFAULT 'https://saldo-q.local',
    npwp TEXT NOT NULL DEFAULT '',
    bank_name TEXT NOT NULL DEFAULT 'Bank BCA',
    bank_account TEXT NOT NULL DEFAULT '1234567890',
    bank_holder TEXT NOT NULL DEFAULT 'PT Saldo-Q Nusantara',
    city TEXT NOT NULL DEFAULT 'Jakarta',
    leader_name TEXT NOT NULL DEFAULT 'Administrator',
    leader_title TEXT NOT NULL DEFAULT 'Direktur',
    august_2026_seeded INTEGER NOT NULL DEFAULT 0,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

INSERT INTO company_settings (id) VALUES (1) ON CONFLICT (id) DO NOTHING;

CREATE TABLE IF NOT EXISTS contact_categories (
    id BIGSERIAL PRIMARY KEY,
    name TEXT NOT NULL UNIQUE,
    color TEXT NOT NULL DEFAULT '#3b82f6',
    is_default INTEGER NOT NULL DEFAULT 0,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

INSERT INTO contact_categories (name, color, is_default) VALUES
    ('Pelanggan', '#2563eb', 1),
    ('Vendor', '#d97706', 1),
    ('Instansi', '#059669', 1)
ON CONFLICT (name) DO NOTHING;

CREATE TABLE IF NOT EXISTS contacts (
    id BIGSERIAL PRIMARY KEY,
    category_id BIGINT NOT NULL REFERENCES contact_categories(id) ON DELETE RESTRICT,
    name TEXT NOT NULL,
    pic_name TEXT NOT NULL DEFAULT '',
    phone TEXT NOT NULL,
    email TEXT NOT NULL DEFAULT '',
    address TEXT NOT NULL,
    maps_url TEXT NOT NULL DEFAULT '',
    latitude DOUBLE PRECISION,
    longitude DOUBLE PRECISION,
    notes TEXT NOT NULL DEFAULT '',
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS accounts (
    id BIGSERIAL PRIMARY KEY,
    code TEXT NOT NULL UNIQUE,
    name TEXT NOT NULL,
    type TEXT NOT NULL CHECK (type IN ('ASSET', 'LIABILITY', 'EQUITY', 'REVENUE', 'EXPENSE')),
    description TEXT NOT NULL DEFAULT '',
    is_active INTEGER NOT NULL DEFAULT 1,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

INSERT INTO accounts (code, name, type, description) VALUES
    ('1101', 'Kas Utama', 'ASSET', 'Kas tunai operasional harian'),
    ('1102', 'Bank Operasional', 'ASSET', 'Rekening bank perusahaan'),
    ('1103', 'Piutang Usaha', 'ASSET', 'Tagihan invoice pelanggan belum lunas'),
    ('2101', 'Hutang Usaha', 'LIABILITY', 'Kewajiban kepada vendor atau supplier'),
    ('3101', 'Modal Usaha', 'EQUITY', 'Modal awal dan setoran pemilik'),
    ('4101', 'Pendapatan Penjualan & Jasa', 'REVENUE', 'Pendapatan utama dari penjualan dan jasa'),
    ('4102', 'Pendapatan Lain-lain', 'REVENUE', 'Pendapatan di luar usaha utama'),
    ('5101', 'Beban Operasional', 'EXPENSE', 'Biaya listrik, internet, ATK, dan operasional'),
    ('5102', 'Beban Pembelian & Vendor', 'EXPENSE', 'Pembelian material, barang dagang, dan jasa vendor'),
    ('5103', 'Beban Gaji & Transportasi', 'EXPENSE', 'Biaya tenaga kerja, pengiriman, dan perjalanan')
ON CONFLICT (code) DO NOTHING;

CREATE TABLE IF NOT EXISTS accounting_transactions (
    id BIGSERIAL PRIMARY KEY,
    tx_number TEXT NOT NULL UNIQUE,
    tx_date TEXT NOT NULL,
    tx_type TEXT NOT NULL CHECK (tx_type IN ('OPENING_BALANCE', 'INCOME', 'EXPENSE', 'TRANSFER')),
    debit_account_id BIGINT NOT NULL REFERENCES accounts(id) ON DELETE RESTRICT,
    credit_account_id BIGINT NOT NULL REFERENCES accounts(id) ON DELETE RESTRICT,
    contact_id BIGINT REFERENCES contacts(id) ON DELETE SET NULL,
    amount DOUBLE PRECISION NOT NULL CHECK (amount > 0),
    description TEXT NOT NULL,
    qty_text TEXT NOT NULL DEFAULT '',
    unit_price_text TEXT NOT NULL DEFAULT '',
    tax_category TEXT NOT NULL DEFAULT '',
    reference TEXT NOT NULL DEFAULT '',
    receipt_image TEXT NOT NULL DEFAULT '',
    created_by BIGINT REFERENCES users(id) ON DELETE SET NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS documents (
    id BIGSERIAL PRIMARY KEY,
    doc_type TEXT NOT NULL CHECK (doc_type IN ('NOTA', 'INVOICE', 'KWITANSI')),
    doc_number TEXT NOT NULL UNIQUE,
    doc_date TEXT NOT NULL,
    due_date TEXT NOT NULL DEFAULT '',
    contact_id BIGINT REFERENCES contacts(id) ON DELETE SET NULL,
    recipient_name TEXT NOT NULL,
    recipient_address TEXT NOT NULL DEFAULT '',
    recipient_phone TEXT NOT NULL DEFAULT '',
    status TEXT NOT NULL DEFAULT 'DRAFT' CHECK (status IN ('DRAFT', 'TERKIRIM', 'LUNAS', 'BATAL')),
    subtotal DOUBLE PRECISION NOT NULL DEFAULT 0,
    discount DOUBLE PRECISION NOT NULL DEFAULT 0,
    tax_percent DOUBLE PRECISION NOT NULL DEFAULT 0,
    tax_amount DOUBLE PRECISION NOT NULL DEFAULT 0,
    total DOUBLE PRECISION NOT NULL DEFAULT 0,
    payment_method TEXT NOT NULL DEFAULT 'Transfer Bank',
    purpose TEXT NOT NULL DEFAULT '',
    notes TEXT NOT NULL DEFAULT '',
    signed_by TEXT NOT NULL DEFAULT '',
    signed_title TEXT NOT NULL DEFAULT '',
    accounting_tx_id BIGINT REFERENCES accounting_transactions(id) ON DELETE SET NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS document_items (
    id BIGSERIAL PRIMARY KEY,
    document_id BIGINT NOT NULL REFERENCES documents(id) ON DELETE CASCADE,
    stock_item_id BIGINT,
    item_name TEXT NOT NULL,
    qty DOUBLE PRECISION NOT NULL DEFAULT 1,
    unit TEXT NOT NULL DEFAULT 'pcs',
    unit_price DOUBLE PRECISION NOT NULL DEFAULT 0,
    total_price DOUBLE PRECISION NOT NULL DEFAULT 0,
    description TEXT NOT NULL DEFAULT ''
);

CREATE TABLE IF NOT EXISTS gallery_photos (
    id BIGSERIAL PRIMARY KEY,
    title TEXT NOT NULL,
    description TEXT NOT NULL,
    work_date TEXT NOT NULL,
    location TEXT NOT NULL DEFAULT '',
    contact_id BIGINT REFERENCES contacts(id) ON DELETE SET NULL,
    file_path TEXT NOT NULL,
    original_name TEXT NOT NULL DEFAULT '',
    uploaded_by BIGINT REFERENCES users(id) ON DELETE SET NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS letters (
    id BIGSERIAL PRIMARY KEY,
    letter_type TEXT NOT NULL CHECK (letter_type IN ('SURAT_JALAN', 'SURAT_PENAWARAN', 'SURAT_KERJASAMA')),
    letter_number TEXT NOT NULL UNIQUE,
    letter_date TEXT NOT NULL,
    subject TEXT NOT NULL,
    contact_id BIGINT REFERENCES contacts(id) ON DELETE SET NULL,
    recipient_name TEXT NOT NULL,
    recipient_title TEXT NOT NULL DEFAULT '',
    recipient_address TEXT NOT NULL DEFAULT '',
    recipient_phone TEXT NOT NULL DEFAULT '',
    sender_name TEXT NOT NULL DEFAULT '',
    sender_title TEXT NOT NULL DEFAULT '',
    attachment TEXT NOT NULL DEFAULT '-',
    status TEXT NOT NULL DEFAULT 'DRAFT' CHECK (status IN ('DRAFT', 'TERKIRIM', 'DISETUJUI', 'SELESAI')),
    payload_json TEXT NOT NULL DEFAULT '{}',
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS company_assets (
    id BIGSERIAL PRIMARY KEY,
    asset_code TEXT NOT NULL UNIQUE,
    name TEXT NOT NULL,
    category TEXT NOT NULL DEFAULT 'Kendaraan',
    specifications TEXT NOT NULL DEFAULT '',
    quantity DOUBLE PRECISION NOT NULL DEFAULT 1,
    unit_value DOUBLE PRECISION NOT NULL DEFAULT 0,
    total_value DOUBLE PRECISION NOT NULL DEFAULT 0,
    purchase_date TEXT NOT NULL DEFAULT '',
    condition_status TEXT NOT NULL DEFAULT 'Baik',
    location TEXT NOT NULL DEFAULT '',
    completeness_notes TEXT NOT NULL DEFAULT '',
    item_photo TEXT NOT NULL DEFAULT '',
    plate_number TEXT NOT NULL DEFAULT '',
    plate_photo TEXT NOT NULL DEFAULT '',
    created_by BIGINT REFERENCES users(id) ON DELETE SET NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS asset_attachments (
    id BIGSERIAL PRIMARY KEY,
    asset_id BIGINT NOT NULL REFERENCES company_assets(id) ON DELETE CASCADE,
    doc_label TEXT NOT NULL DEFAULT 'Surat Kelengkapan',
    file_path TEXT NOT NULL,
    original_name TEXT NOT NULL DEFAULT '',
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS stock_units (
    id BIGSERIAL PRIMARY KEY,
    name TEXT NOT NULL UNIQUE,
    symbol TEXT NOT NULL DEFAULT '',
    is_default INTEGER NOT NULL DEFAULT 0,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

INSERT INTO stock_units (name, symbol, is_default) VALUES
    ('Ton', 'Ton', 1),
    ('Kubik (m3)', 'm3', 1),
    ('Kilogram', 'Kg', 1),
    ('Rit', 'Rit', 1),
    ('Karung', 'Karung', 1)
ON CONFLICT (name) DO NOTHING;

CREATE TABLE IF NOT EXISTS stock_items (
    id BIGSERIAL PRIMARY KEY,
    item_code TEXT NOT NULL UNIQUE,
    name TEXT NOT NULL,
    category TEXT NOT NULL DEFAULT 'Hasil Stone Crusher',
    unit_name TEXT NOT NULL DEFAULT 'Ton',
    current_stock DOUBLE PRECISION NOT NULL DEFAULT 0,
    default_price DOUBLE PRECISION NOT NULL DEFAULT 0,
    notes TEXT NOT NULL DEFAULT '',
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS stock_movements (
    id BIGSERIAL PRIMARY KEY,
    movement_number TEXT NOT NULL UNIQUE,
    stock_item_id BIGINT NOT NULL REFERENCES stock_items(id) ON DELETE CASCADE,
    movement_type TEXT NOT NULL CHECK (movement_type IN ('IN', 'OUT')),
    movement_date TEXT NOT NULL,
    quantity DOUBLE PRECISION NOT NULL,
    unit_name TEXT NOT NULL DEFAULT 'Ton',
    source_type TEXT NOT NULL DEFAULT 'CRUSHER',
    weighbridge_factory TEXT NOT NULL DEFAULT '',
    weigh_ticket_number TEXT NOT NULL DEFAULT '',
    gross_weight DOUBLE PRECISION NOT NULL DEFAULT 0,
    tare_weight DOUBLE PRECISION NOT NULL DEFAULT 0,
    net_weight DOUBLE PRECISION NOT NULL DEFAULT 0,
    weigh_photo TEXT NOT NULL DEFAULT '',
    document_id BIGINT REFERENCES documents(id) ON DELETE SET NULL,
    reference TEXT NOT NULL DEFAULT '',
    notes TEXT NOT NULL DEFAULT '',
    created_by BIGINT REFERENCES users(id) ON DELETE SET NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS dispatch_logs (
    id BIGSERIAL PRIMARY KEY,
    asset_id BIGINT NOT NULL REFERENCES company_assets(id) ON DELETE CASCADE,
    vehicle_name TEXT NOT NULL,
    plate_number TEXT NOT NULL DEFAULT '',
    driver_id BIGINT REFERENCES structural_members(id) ON DELETE SET NULL,
    driver_name TEXT NOT NULL,
    destination TEXT NOT NULL,
    cargo_info TEXT NOT NULL DEFAULT '',
    reference TEXT NOT NULL DEFAULT '',
    status TEXT NOT NULL DEFAULT 'DELIVERING' CHECK (status IN ('DELIVERING', 'COMPLETED')),
    departed_at TEXT NOT NULL,
    returned_at TEXT NOT NULL DEFAULT '',
    notes TEXT NOT NULL DEFAULT '',
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS structural_categories (
    id BIGSERIAL PRIMARY KEY,
    name TEXT NOT NULL UNIQUE,
    hierarchy_level INTEGER NOT NULL DEFAULT 3,
    color TEXT NOT NULL DEFAULT '#059669',
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

INSERT INTO structural_categories (name, hierarchy_level, color) VALUES
    ('Direktur', 1, '#047857'),
    ('Wakil Direktur / Manajer', 2, '#0284c7'),
    ('Pegawai Admin', 3, '#7c3aed'),
    ('Operator / Produksi', 4, '#d97706'),
    ('Driver', 5, '#0f766e')
ON CONFLICT (name) DO NOTHING;

CREATE TABLE IF NOT EXISTS delivery_records (
    id BIGSERIAL PRIMARY KEY,
    delivery_date TEXT NOT NULL,
    description TEXT NOT NULL,
    plate_number TEXT NOT NULL DEFAULT '',
    unit TEXT NOT NULL DEFAULT 'TON',
    abu_batu_qty DOUBLE PRECISION NOT NULL DEFAULT 0,
    abu_batu_price DOUBLE PRECISION NOT NULL DEFAULT 0,
    abu_batu_total DOUBLE PRECISION NOT NULL DEFAULT 0,
    medium_qty DOUBLE PRECISION NOT NULL DEFAULT 0,
    medium_price DOUBLE PRECISION NOT NULL DEFAULT 0,
    medium_total DOUBLE PRECISION NOT NULL DEFAULT 0,
    split12_qty DOUBLE PRECISION NOT NULL DEFAULT 0,
    split12_price DOUBLE PRECISION NOT NULL DEFAULT 0,
    split12_total DOUBLE PRECISION NOT NULL DEFAULT 0,
    split11_qty DOUBLE PRECISION NOT NULL DEFAULT 0,
    split11_price DOUBLE PRECISION NOT NULL DEFAULT 0,
    split11_total DOUBLE PRECISION NOT NULL DEFAULT 0,
    grand_total DOUBLE PRECISION NOT NULL DEFAULT 0,
    notes TEXT NOT NULL DEFAULT '',
    created_by BIGINT REFERENCES users(id) ON DELETE SET NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_contacts_category ON contacts(category_id);
CREATE INDEX IF NOT EXISTS idx_tx_date ON accounting_transactions(tx_date);
CREATE INDEX IF NOT EXISTS idx_documents_type ON documents(doc_type);
CREATE INDEX IF NOT EXISTS idx_letters_type ON letters(letter_type);
CREATE INDEX IF NOT EXISTS idx_gallery_date ON gallery_photos(work_date);
CREATE INDEX IF NOT EXISTS idx_assets_category ON company_assets(category);
CREATE INDEX IF NOT EXISTS idx_stock_movements_item ON stock_movements(stock_item_id);
CREATE INDEX IF NOT EXISTS idx_dispatch_logs_status ON dispatch_logs(status);
CREATE INDEX IF NOT EXISTS idx_delivery_records_date ON delivery_records(delivery_date);
