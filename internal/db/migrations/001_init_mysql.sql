CREATE TABLE IF NOT EXISTS users (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    username VARCHAR(100) NOT NULL UNIQUE,
    email VARCHAR(191) UNIQUE,
    password_hash VARCHAR(255),
    full_name VARCHAR(191) NOT NULL,
    role VARCHAR(50) NOT NULL DEFAULT 'administrator',
    status VARCHAR(20) NOT NULL DEFAULT 'ACTIVE',
    allowed_menus VARCHAR(1000) NOT NULL DEFAULT '["dashboard","accounting","contacts","documents","gallery","esurat","structural"]',
    auth_provider VARCHAR(50) NOT NULL DEFAULT 'local',
    google_id VARCHAR(191),
    avatar_url MEDIUMTEXT,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS structural_members (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    full_name VARCHAR(191) NOT NULL,
    position_type VARCHAR(30) NOT NULL,
    position_title VARCHAR(191) NOT NULL,
    nip VARCHAR(100) NOT NULL DEFAULT '',
    phone VARCHAR(60) NOT NULL DEFAULT '',
    email VARCHAR(191) NOT NULL DEFAULT '',
    is_active INT NOT NULL DEFAULT 1,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS company_settings (
    id INT PRIMARY KEY,
    company_name VARCHAR(191) NOT NULL DEFAULT 'PT Saldo-Q Nusantara',
    tagline VARCHAR(255) NOT NULL DEFAULT 'Solusi Bisnis, Akuntansi & Administrasi Terpadu',
    address VARCHAR(500) NOT NULL DEFAULT 'Jl. Merdeka No. 10, Jakarta Pusat',
    phone VARCHAR(50) NOT NULL DEFAULT '021-5550199',
    email VARCHAR(191) NOT NULL DEFAULT 'admin@saldo-q.local',
    website VARCHAR(191) NOT NULL DEFAULT 'https://saldo-q.local',
    npwp VARCHAR(100) NOT NULL DEFAULT '',
    bank_name VARCHAR(100) NOT NULL DEFAULT 'Bank BCA',
    bank_account VARCHAR(100) NOT NULL DEFAULT '1234567890',
    bank_holder VARCHAR(191) NOT NULL DEFAULT 'PT Saldo-Q Nusantara',
    city VARCHAR(100) NOT NULL DEFAULT 'Jakarta',
    leader_name VARCHAR(191) NOT NULL DEFAULT 'Administrator',
    leader_title VARCHAR(100) NOT NULL DEFAULT 'Direktur',
    august_2026_seeded INT NOT NULL DEFAULT 0,
    updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

INSERT IGNORE INTO company_settings (id) VALUES (1);

CREATE TABLE IF NOT EXISTS contact_categories (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    name VARCHAR(100) NOT NULL UNIQUE,
    color VARCHAR(30) NOT NULL DEFAULT '#3b82f6',
    is_default INT NOT NULL DEFAULT 0,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

INSERT IGNORE INTO contact_categories (name, color, is_default) VALUES
    ('Pelanggan', '#2563eb', 1),
    ('Vendor', '#d97706', 1),
    ('Instansi', '#059669', 1);

CREATE TABLE IF NOT EXISTS contacts (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    category_id BIGINT NOT NULL,
    name VARCHAR(191) NOT NULL,
    pic_name VARCHAR(191) NOT NULL DEFAULT '',
    phone VARCHAR(60) NOT NULL,
    email VARCHAR(191) NOT NULL DEFAULT '',
    address VARCHAR(500) NOT NULL,
    maps_url VARCHAR(500) NOT NULL DEFAULT '',
    latitude DOUBLE,
    longitude DOUBLE,
    notes VARCHAR(1000) NOT NULL DEFAULT '',
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    INDEX idx_contacts_category (category_id),
    FOREIGN KEY (category_id) REFERENCES contact_categories(id) ON DELETE RESTRICT
);

CREATE TABLE IF NOT EXISTS accounts (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    code VARCHAR(50) NOT NULL UNIQUE,
    name VARCHAR(191) NOT NULL,
    type VARCHAR(20) NOT NULL,
    description VARCHAR(500) NOT NULL DEFAULT '',
    is_active INT NOT NULL DEFAULT 1,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

INSERT IGNORE INTO accounts (code, name, type, description) VALUES
    ('1101', 'Kas Utama', 'ASSET', 'Kas tunai operasional harian'),
    ('1102', 'Bank Operasional', 'ASSET', 'Rekening bank perusahaan'),
    ('1103', 'Piutang Usaha', 'ASSET', 'Tagihan invoice pelanggan belum lunas'),
    ('2101', 'Hutang Usaha', 'LIABILITY', 'Kewajiban kepada vendor atau supplier'),
    ('3101', 'Modal Usaha', 'EQUITY', 'Modal awal dan setoran pemilik'),
    ('4101', 'Pendapatan Penjualan & Jasa', 'REVENUE', 'Pendapatan utama dari penjualan dan jasa'),
    ('4102', 'Pendapatan Lain-lain', 'REVENUE', 'Pendapatan di luar usaha utama'),
    ('5101', 'Beban Operasional', 'EXPENSE', 'Biaya listrik, internet, ATK, dan operasional'),
    ('5102', 'Beban Pembelian & Vendor', 'EXPENSE', 'Pembelian material, barang dagang, dan jasa vendor'),
    ('5103', 'Beban Gaji & Transportasi', 'EXPENSE', 'Biaya tenaga kerja, pengiriman, dan perjalanan');

CREATE TABLE IF NOT EXISTS accounting_transactions (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    tx_number VARCHAR(100) NOT NULL UNIQUE,
    tx_date VARCHAR(20) NOT NULL,
    tx_type VARCHAR(30) NOT NULL,
    debit_account_id BIGINT NOT NULL,
    credit_account_id BIGINT NOT NULL,
    contact_id BIGINT,
    amount DOUBLE NOT NULL,
    description VARCHAR(1000) NOT NULL,
    qty_text VARCHAR(60) NOT NULL DEFAULT '',
    unit_price_text VARCHAR(80) NOT NULL DEFAULT '',
    tax_category VARCHAR(60) NOT NULL DEFAULT '',
    reference VARCHAR(191) NOT NULL DEFAULT '',
    receipt_image MEDIUMTEXT,
    created_by BIGINT,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    INDEX idx_tx_date (tx_date),
    FOREIGN KEY (debit_account_id) REFERENCES accounts(id) ON DELETE RESTRICT,
    FOREIGN KEY (credit_account_id) REFERENCES accounts(id) ON DELETE RESTRICT,
    FOREIGN KEY (contact_id) REFERENCES contacts(id) ON DELETE SET NULL,
    FOREIGN KEY (created_by) REFERENCES users(id) ON DELETE SET NULL
);

CREATE TABLE IF NOT EXISTS documents (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    doc_type VARCHAR(20) NOT NULL,
    doc_number VARCHAR(100) NOT NULL UNIQUE,
    doc_date VARCHAR(20) NOT NULL,
    due_date VARCHAR(20) NOT NULL DEFAULT '',
    contact_id BIGINT,
    recipient_name VARCHAR(191) NOT NULL,
    recipient_address VARCHAR(500) NOT NULL DEFAULT '',
    recipient_phone VARCHAR(60) NOT NULL DEFAULT '',
    status VARCHAR(20) NOT NULL DEFAULT 'DRAFT',
    subtotal DOUBLE NOT NULL DEFAULT 0,
    discount DOUBLE NOT NULL DEFAULT 0,
    tax_percent DOUBLE NOT NULL DEFAULT 0,
    tax_amount DOUBLE NOT NULL DEFAULT 0,
    total DOUBLE NOT NULL DEFAULT 0,
    payment_method VARCHAR(60) NOT NULL DEFAULT 'Transfer Bank',
    purpose VARCHAR(1000) NOT NULL DEFAULT '',
    notes VARCHAR(1000) NOT NULL DEFAULT '',
    signed_by VARCHAR(191) NOT NULL DEFAULT '',
    signed_title VARCHAR(191) NOT NULL DEFAULT '',
    accounting_tx_id BIGINT,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    INDEX idx_documents_type (doc_type),
    FOREIGN KEY (contact_id) REFERENCES contacts(id) ON DELETE SET NULL,
    FOREIGN KEY (accounting_tx_id) REFERENCES accounting_transactions(id) ON DELETE SET NULL
);

CREATE TABLE IF NOT EXISTS document_items (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    document_id BIGINT NOT NULL,
    stock_item_id BIGINT,
    item_name VARCHAR(255) NOT NULL,
    qty DOUBLE NOT NULL DEFAULT 1,
    unit VARCHAR(40) NOT NULL DEFAULT 'pcs',
    unit_price DOUBLE NOT NULL DEFAULT 0,
    total_price DOUBLE NOT NULL DEFAULT 0,
    description VARCHAR(500) NOT NULL DEFAULT '',
    FOREIGN KEY (document_id) REFERENCES documents(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS gallery_photos (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    title VARCHAR(255) NOT NULL,
    description MEDIUMTEXT NOT NULL,
    work_date VARCHAR(20) NOT NULL,
    location VARCHAR(255) NOT NULL DEFAULT '',
    contact_id BIGINT,
    file_path MEDIUMTEXT NOT NULL,
    original_name VARCHAR(255) NOT NULL DEFAULT '',
    uploaded_by BIGINT,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    INDEX idx_gallery_date (work_date),
    FOREIGN KEY (contact_id) REFERENCES contacts(id) ON DELETE SET NULL,
    FOREIGN KEY (uploaded_by) REFERENCES users(id) ON DELETE SET NULL
);

CREATE TABLE IF NOT EXISTS letters (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    letter_type VARCHAR(30) NOT NULL,
    letter_number VARCHAR(100) NOT NULL UNIQUE,
    letter_date VARCHAR(20) NOT NULL,
    subject VARCHAR(255) NOT NULL,
    contact_id BIGINT,
    recipient_name VARCHAR(191) NOT NULL,
    recipient_title VARCHAR(191) NOT NULL DEFAULT '',
    recipient_address VARCHAR(500) NOT NULL DEFAULT '',
    recipient_phone VARCHAR(60) NOT NULL DEFAULT '',
    sender_name VARCHAR(191) NOT NULL DEFAULT '',
    sender_title VARCHAR(191) NOT NULL DEFAULT '',
    attachment VARCHAR(100) NOT NULL DEFAULT '-',
    status VARCHAR(20) NOT NULL DEFAULT 'DRAFT',
    payload_json MEDIUMTEXT NOT NULL,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    INDEX idx_letters_type (letter_type),
    FOREIGN KEY (contact_id) REFERENCES contacts(id) ON DELETE SET NULL
);

CREATE TABLE IF NOT EXISTS company_assets (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    asset_code VARCHAR(100) NOT NULL UNIQUE,
    name VARCHAR(255) NOT NULL,
    category VARCHAR(100) NOT NULL DEFAULT 'Kendaraan',
    specifications MEDIUMTEXT NOT NULL,
    quantity DOUBLE NOT NULL DEFAULT 1,
    unit_value DOUBLE NOT NULL DEFAULT 0,
    total_value DOUBLE NOT NULL DEFAULT 0,
    purchase_date VARCHAR(20) NOT NULL DEFAULT '',
    condition_status VARCHAR(50) NOT NULL DEFAULT 'Baik',
    location VARCHAR(255) NOT NULL DEFAULT '',
    completeness_notes MEDIUMTEXT NOT NULL,
    item_photo MEDIUMTEXT NOT NULL,
    plate_number VARCHAR(60) NOT NULL DEFAULT '',
    plate_photo MEDIUMTEXT,
    created_by BIGINT,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    INDEX idx_assets_category (category),
    FOREIGN KEY (created_by) REFERENCES users(id) ON DELETE SET NULL
);

CREATE TABLE IF NOT EXISTS asset_attachments (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    asset_id BIGINT NOT NULL,
    doc_label VARCHAR(191) NOT NULL DEFAULT 'Surat Kelengkapan',
    file_path MEDIUMTEXT NOT NULL,
    original_name VARCHAR(255) NOT NULL DEFAULT '',
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (asset_id) REFERENCES company_assets(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS stock_units (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    name VARCHAR(100) NOT NULL UNIQUE,
    symbol VARCHAR(40) NOT NULL DEFAULT '',
    is_default INT NOT NULL DEFAULT 0,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

INSERT IGNORE INTO stock_units (name, symbol, is_default) VALUES
    ('Ton', 'Ton', 1),
    ('Kubik (m3)', 'm3', 1),
    ('Kilogram', 'Kg', 1),
    ('Rit', 'Rit', 1),
    ('Karung', 'Karung', 1);

CREATE TABLE IF NOT EXISTS stock_items (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    item_code VARCHAR(100) NOT NULL UNIQUE,
    name VARCHAR(191) NOT NULL,
    category VARCHAR(100) NOT NULL DEFAULT 'Hasil Stone Crusher',
    unit_name VARCHAR(100) NOT NULL DEFAULT 'Ton',
    current_stock DOUBLE NOT NULL DEFAULT 0,
    default_price DOUBLE NOT NULL DEFAULT 0,
    notes VARCHAR(1000) NOT NULL DEFAULT '',
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS stock_movements (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    movement_number VARCHAR(100) NOT NULL UNIQUE,
    stock_item_id BIGINT NOT NULL,
    movement_type VARCHAR(20) NOT NULL,
    movement_date VARCHAR(20) NOT NULL,
    quantity DOUBLE NOT NULL,
    unit_name VARCHAR(100) NOT NULL DEFAULT 'Ton',
    source_type VARCHAR(50) NOT NULL DEFAULT 'CRUSHER',
    weighbridge_factory VARCHAR(191) NOT NULL DEFAULT '',
    weigh_ticket_number VARCHAR(100) NOT NULL DEFAULT '',
    gross_weight DOUBLE NOT NULL DEFAULT 0,
    tare_weight DOUBLE NOT NULL DEFAULT 0,
    net_weight DOUBLE NOT NULL DEFAULT 0,
    weigh_photo MEDIUMTEXT,
    document_id BIGINT,
    reference VARCHAR(191) NOT NULL DEFAULT '',
    notes VARCHAR(1000) NOT NULL DEFAULT '',
    created_by BIGINT,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    INDEX idx_stock_movements_item (stock_item_id),
    FOREIGN KEY (stock_item_id) REFERENCES stock_items(id) ON DELETE CASCADE,
    FOREIGN KEY (document_id) REFERENCES documents(id) ON DELETE SET NULL,
    FOREIGN KEY (created_by) REFERENCES users(id) ON DELETE SET NULL
);

CREATE TABLE IF NOT EXISTS dispatch_logs (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    asset_id BIGINT NOT NULL,
    vehicle_name VARCHAR(191) NOT NULL,
    plate_number VARCHAR(60) NOT NULL DEFAULT '',
    driver_id BIGINT,
    driver_name VARCHAR(191) NOT NULL,
    destination VARCHAR(255) NOT NULL,
    cargo_info VARCHAR(255) NOT NULL DEFAULT '',
    reference VARCHAR(191) NOT NULL DEFAULT '',
    status VARCHAR(30) NOT NULL DEFAULT 'DELIVERING',
    departed_at VARCHAR(40) NOT NULL,
    returned_at VARCHAR(40) NOT NULL DEFAULT '',
    notes VARCHAR(1000) NOT NULL DEFAULT '',
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    INDEX idx_dispatch_logs_status (status),
    FOREIGN KEY (asset_id) REFERENCES company_assets(id) ON DELETE CASCADE,
    FOREIGN KEY (driver_id) REFERENCES structural_members(id) ON DELETE SET NULL
);

CREATE TABLE IF NOT EXISTS structural_categories (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    name VARCHAR(100) NOT NULL UNIQUE,
    hierarchy_level INT NOT NULL DEFAULT 3,
    color VARCHAR(30) NOT NULL DEFAULT '#059669',
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

INSERT IGNORE INTO structural_categories (name, hierarchy_level, color) VALUES
    ('Direktur', 1, '#047857'),
    ('Wakil Direktur / Manajer', 2, '#0284c7'),
    ('Pegawai Admin', 3, '#7c3aed'),
    ('Operator / Produksi', 4, '#d97706'),
    ('Driver', 5, '#0f766e');

CREATE TABLE IF NOT EXISTS delivery_records (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    delivery_date VARCHAR(20) NOT NULL,
    description VARCHAR(255) NOT NULL,
    plate_number VARCHAR(60) NOT NULL DEFAULT '',
    unit VARCHAR(30) NOT NULL DEFAULT 'TON',
    abu_batu_qty DOUBLE NOT NULL DEFAULT 0,
    abu_batu_price DOUBLE NOT NULL DEFAULT 0,
    abu_batu_total DOUBLE NOT NULL DEFAULT 0,
    medium_qty DOUBLE NOT NULL DEFAULT 0,
    medium_price DOUBLE NOT NULL DEFAULT 0,
    medium_total DOUBLE NOT NULL DEFAULT 0,
    split12_qty DOUBLE NOT NULL DEFAULT 0,
    split12_price DOUBLE NOT NULL DEFAULT 0,
    split12_total DOUBLE NOT NULL DEFAULT 0,
    split11_qty DOUBLE NOT NULL DEFAULT 0,
    split11_price DOUBLE NOT NULL DEFAULT 0,
    split11_total DOUBLE NOT NULL DEFAULT 0,
    grand_total DOUBLE NOT NULL DEFAULT 0,
    notes VARCHAR(500) NOT NULL DEFAULT '',
    created_by BIGINT,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    INDEX idx_delivery_records_date (delivery_date),
    FOREIGN KEY (created_by) REFERENCES users(id) ON DELETE SET NULL
);
