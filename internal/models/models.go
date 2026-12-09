package models

type User struct {
	ID           int64    `json:"id"`
	Username     string   `json:"username"`
	Email        string   `json:"email"`
	FullName     string   `json:"full_name"`
	Role         string   `json:"role"`
	Status       string   `json:"status"`
	AllowedMenus []string `json:"allowed_menus"`
	AuthProvider string   `json:"auth_provider"`
	AvatarURL    string   `json:"avatar_url"`
	CreatedAt    string   `json:"created_at"`
}

type StructuralCategory struct {
	ID             int64  `json:"id"`
	Name           string `json:"name"`
	HierarchyLevel int    `json:"hierarchy_level"`
	Color          string `json:"color"`
	CreatedAt      string `json:"created_at"`
}

type StructuralMember struct {
	ID                  int64  `json:"id"`
	FullName            string `json:"full_name"`
	PositionType        string `json:"position_type"`
	PositionTitle       string `json:"position_title"`
	CategoryName        string `json:"category_name"`
	HierarchyLevel      int    `json:"hierarchy_level"`
	PhotoURL            string `json:"photo_url"`
	NIP                 string `json:"nip"`
	Phone               string `json:"phone"`
	Email               string `json:"email"`
	IsActive            bool   `json:"is_active"`
	DutyStatus          string `json:"duty_status"`
	CurrentVehicleID    *int64 `json:"current_vehicle_id"`
	CurrentVehiclePlate string `json:"current_vehicle_plate"`
	CurrentDestination  string `json:"current_destination"`
	CreatedAt           string `json:"created_at"`
	UpdatedAt           string `json:"updated_at"`
}

type CompanySettings struct {
	ID          int64  `json:"id"`
	CompanyName string `json:"company_name"`
	Tagline     string `json:"tagline"`
	Address     string `json:"address"`
	Phone       string `json:"phone"`
	Email       string `json:"email"`
	Website     string `json:"website"`
	NPWP        string `json:"npwp"`
	BankName    string `json:"bank_name"`
	BankAccount string `json:"bank_account"`
	BankHolder  string `json:"bank_holder"`
	City        string `json:"city"`
	LeaderName  string `json:"leader_name"`
	LeaderTitle string `json:"leader_title"`
	UpdatedAt   string `json:"updated_at"`
}

type ContactCategory struct {
	ID         int64  `json:"id"`
	Name       string `json:"name"`
	Color      string `json:"color"`
	IsDefault  bool   `json:"is_default"`
	UsageCount int    `json:"usage_count"`
	CreatedAt  string `json:"created_at"`
}

type Contact struct {
	ID            int64    `json:"id"`
	CategoryID    int64    `json:"category_id"`
	CategoryName  string   `json:"category_name"`
	CategoryColor string   `json:"category_color"`
	Name          string   `json:"name"`
	PICName       string   `json:"pic_name"`
	Phone         string   `json:"phone"`
	Email         string   `json:"email"`
	Address       string   `json:"address"`
	MapsURL       string   `json:"maps_url"`
	Latitude      *float64 `json:"latitude"`
	Longitude     *float64 `json:"longitude"`
	Notes         string   `json:"notes"`
	CreatedAt     string   `json:"created_at"`
	UpdatedAt     string   `json:"updated_at"`
}

type Account struct {
	ID          int64   `json:"id"`
	Code        string  `json:"code"`
	Name        string  `json:"name"`
	Type        string  `json:"type"`
	Description string  `json:"description"`
	IsActive    bool    `json:"is_active"`
	Balance     float64 `json:"balance"`
	CreatedAt   string  `json:"created_at"`
}

type AccountingTransaction struct {
	ID                int64   `json:"id"`
	RowNo             int     `json:"row_no"`
	TxNumber          string  `json:"tx_number"`
	TxDate            string  `json:"tx_date"`
	TxType            string  `json:"tx_type"`
	DebitAccountID    int64   `json:"debit_account_id"`
	DebitAccountName  string  `json:"debit_account_name"`
	DebitAccountCode  string  `json:"debit_account_code"`
	CreditAccountID   int64   `json:"credit_account_id"`
	CreditAccountName string  `json:"credit_account_name"`
	CreditAccountCode string  `json:"credit_account_code"`
	ContactID         *int64  `json:"contact_id"`
	ContactName       string  `json:"contact_name"`
	Amount            float64 `json:"amount"`
	RunningBalance    float64 `json:"running_balance"`
	Description       string  `json:"description"`
	QtyText           string  `json:"qty_text"`
	UnitPriceText     string  `json:"unit_price_text"`
	TaxCategory       string  `json:"tax_category"`
	Reference         string  `json:"reference"`
	ReceiptImage      string  `json:"receipt_image"`
	CreatedAt         string  `json:"created_at"`
}

type AccountingSummary struct {
	OpeningBalance float64   `json:"opening_balance"`
	TotalIncome    float64   `json:"total_income"`
	TotalExpense   float64   `json:"total_expense"`
	NetProfit      float64   `json:"net_profit"`
	CashBalance    float64   `json:"cash_balance"`
	Receivables    float64   `json:"receivables"`
	Payables       float64   `json:"payables"`
	TotalContacts  int       `json:"total_contacts"`
	TotalDocs      int       `json:"total_docs"`
	TotalPhotos    int       `json:"total_photos"`
	TotalLetters   int       `json:"total_letters"`
	MonthlySeries  []Monthly `json:"monthly_series"`
}

type Monthly struct {
	Month   string  `json:"month"`
	Income  float64 `json:"income"`
	Expense float64 `json:"expense"`
}

type DocumentItem struct {
	ID          int64   `json:"id"`
	DocumentID  int64   `json:"document_id"`
	StockItemID *int64  `json:"stock_item_id"`
	ItemDate    string  `json:"item_date"`
	ItemName    string  `json:"item_name"`
	Qty         float64 `json:"qty"`
	Unit        string  `json:"unit"`
	UnitPrice   float64 `json:"unit_price"`
	TotalPrice  float64 `json:"total_price"`
	Description string  `json:"description"`
}

type WeighingRecord struct {
	Tanggal     string  `json:"tanggal"`
	JenisBarang string  `json:"jenis_barang"`
	NoRecord    string  `json:"no_record"`
	NoPol       string  `json:"no_pol"`
	Netto       float64 `json:"netto"`
	Unit        string  `json:"unit"`
	Price       float64 `json:"price"`
	SubTotal    float64 `json:"sub_total"`
}

type Document struct {
	ID               int64            `json:"id"`
	DocType          string           `json:"doc_type"`
	DocNumber        string           `json:"doc_number"`
	DocDate          string           `json:"doc_date"`
	DueDate          string           `json:"due_date"`
	ContactID        *int64           `json:"contact_id"`
	RecipientName    string           `json:"recipient_name"`
	RecipientAddress string           `json:"recipient_address"`
	RecipientPhone   string           `json:"recipient_phone"`
	PurchaserName    string           `json:"purchaser_name"`
	SellerName       string           `json:"seller_name"`
	Status           string           `json:"status"`
	Subtotal         float64          `json:"subtotal"`
	DP1              float64          `json:"dp1"`
	DP2              float64          `json:"dp2"`
	Discount         float64          `json:"discount"`
	TaxPercent       float64          `json:"tax_percent"`
	TaxAmount        float64          `json:"tax_amount"`
	Total            float64          `json:"total"`
	PaymentMethod    string           `json:"payment_method"`
	Purpose          string           `json:"purpose"`
	Notes            string           `json:"notes"`
	SignedBy         string           `json:"signed_by"`
	SignedTitle      string           `json:"signed_title"`
	AccountingTxID   *int64           `json:"accounting_tx_id"`
	Items            []DocumentItem   `json:"items"`
	WeighingRecords  []WeighingRecord `json:"weighing_records"`
	CreatedAt        string           `json:"created_at"`
	UpdatedAt        string           `json:"updated_at"`
}

type GalleryPhoto struct {
	ID           int64  `json:"id"`
	Title        string `json:"title"`
	Description  string `json:"description"`
	WorkDate     string `json:"work_date"`
	Location     string `json:"location"`
	ContactID    *int64 `json:"contact_id"`
	ContactName  string `json:"contact_name"`
	FilePath     string `json:"file_path"`
	OriginalName string `json:"original_name"`
	CreatedAt    string `json:"created_at"`
}

type Letter struct {
	ID               int64  `json:"id"`
	LetterType       string `json:"letter_type"`
	LetterNumber     string `json:"letter_number"`
	LetterDate       string `json:"letter_date"`
	Subject          string `json:"subject"`
	ContactID        *int64 `json:"contact_id"`
	RecipientName    string `json:"recipient_name"`
	RecipientTitle   string `json:"recipient_title"`
	RecipientAddress string `json:"recipient_address"`
	RecipientPhone   string `json:"recipient_phone"`
	SenderName       string `json:"sender_name"`
	SenderTitle      string `json:"sender_title"`
	Attachment       string `json:"attachment"`
	Status           string `json:"status"`
	PayloadJSON      string `json:"payload_json"`
	CreatedAt        string `json:"created_at"`
	UpdatedAt        string `json:"updated_at"`
}

type AssetAttachment struct {
	ID           int64  `json:"id"`
	AssetID      int64  `json:"asset_id"`
	DocLabel     string `json:"doc_label"`
	FilePath     string `json:"file_path"`
	OriginalName string `json:"original_name"`
	CreatedAt    string `json:"created_at"`
}

type CompanyAsset struct {
	ID                 int64             `json:"id"`
	AssetCode          string            `json:"asset_code"`
	Name               string            `json:"name"`
	Category           string            `json:"category"`
	Specifications     string            `json:"specifications"`
	Quantity           float64           `json:"quantity"`
	UnitValue          float64           `json:"unit_value"`
	TotalValue         float64           `json:"total_value"`
	PurchaseDate       string            `json:"purchase_date"`
	ConditionStatus    string            `json:"condition_status"`
	Location           string            `json:"location"`
	CompletenessNotes  string            `json:"completeness_notes"`
	ItemPhoto          string            `json:"item_photo"`
	PlateNumber        string            `json:"plate_number"`
	PlatePhoto         string            `json:"plate_photo"`
	DispatchStatus     string            `json:"dispatch_status"`
	CurrentDriverID    *int64            `json:"current_driver_id"`
	CurrentDriverName  string            `json:"current_driver_name"`
	CurrentDestination string            `json:"current_destination"`
	CurrentCargo       string            `json:"current_cargo"`
	LastDispatchAt     string            `json:"last_dispatch_at"`
	Attachments        []AssetAttachment `json:"attachments"`
	CreatedAt          string            `json:"created_at"`
	UpdatedAt          string            `json:"updated_at"`
}

type StockUnit struct {
	ID        int64  `json:"id"`
	Name      string `json:"name"`
	Symbol    string `json:"symbol"`
	IsDefault bool   `json:"is_default"`
	CreatedAt string `json:"created_at"`
}

type StockItem struct {
	ID           int64   `json:"id"`
	ItemCode     string  `json:"item_code"`
	Name         string  `json:"name"`
	Category     string  `json:"category"`
	UnitName     string  `json:"unit_name"`
	CurrentStock float64 `json:"current_stock"`
	DefaultPrice float64 `json:"default_price"`
	Notes        string  `json:"notes"`
	CreatedAt    string  `json:"created_at"`
	UpdatedAt    string  `json:"updated_at"`
}

type StockMovement struct {
	ID                int64   `json:"id"`
	MovementNumber    string  `json:"movement_number"`
	StockItemID       int64   `json:"stock_item_id"`
	StockItemName     string  `json:"stock_item_name"`
	StockItemCode     string  `json:"stock_item_code"`
	MovementType      string  `json:"movement_type"`
	MovementDate      string  `json:"movement_date"`
	Quantity          float64 `json:"quantity"`
	UnitName          string  `json:"unit_name"`
	SourceType        string  `json:"source_type"`
	WeighbridgeFactory string `json:"weighbridge_factory"`
	WeighTicketNumber string  `json:"weigh_ticket_number"`
	GrossWeight       float64 `json:"gross_weight"`
	TareWeight        float64 `json:"tare_weight"`
	NetWeight         float64 `json:"net_weight"`
	WeighPhoto        string  `json:"weigh_photo"`
	DocumentID        *int64  `json:"document_id"`
	DocumentNumber    string  `json:"document_number"`
	Reference         string  `json:"reference"`
	Notes             string  `json:"notes"`
	CreatedAt         string  `json:"created_at"`
}

type DispatchLog struct {
	ID          int64  `json:"id"`
	AssetID     int64  `json:"asset_id"`
	VehicleName string `json:"vehicle_name"`
	PlateNumber string `json:"plate_number"`
	DriverID    *int64 `json:"driver_id"`
	DriverName  string `json:"driver_name"`
	Destination string `json:"destination"`
	CargoInfo   string `json:"cargo_info"`
	Reference   string `json:"reference"`
	Status      string `json:"status"`
	DepartedAt  string `json:"departed_at"`
	ReturnedAt  string `json:"returned_at"`
	Notes       string `json:"notes"`
	CreatedAt   string `json:"created_at"`
}

type DeliveryRecord struct {
	ID           int64   `json:"id"`
	RowNo        int     `json:"row_no"`
	DeliveryDate string  `json:"delivery_date"`
	Description  string  `json:"description"`
	PlateNumber  string  `json:"plate_number"`
	Unit         string  `json:"unit"`
	AbuBatuQty   float64 `json:"abu_batu_qty"`
	AbuBatuPrice float64 `json:"abu_batu_price"`
	AbuBatuTotal float64 `json:"abu_batu_total"`
	MediumQty    float64 `json:"medium_qty"`
	MediumPrice  float64 `json:"medium_price"`
	MediumTotal  float64 `json:"medium_total"`
	Split12Qty   float64 `json:"split12_qty"`
	Split12Price float64 `json:"split12_price"`
	Split12Total float64 `json:"split12_total"`
	Split11Qty   float64 `json:"split11_qty"`
	Split11Price float64 `json:"split11_price"`
	Split11Total float64 `json:"split11_total"`
	GrandTotal   float64 `json:"grand_total"`
	Notes        string  `json:"notes"`
	CreatedAt    string  `json:"created_at"`
}
