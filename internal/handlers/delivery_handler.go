package handlers

import (
	"fmt"
	"math"
	"net/http"
	"strings"
	"time"

	"saldo-q/internal/auth"
	"saldo-q/internal/models"
)

type deliveryInput struct {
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
	Notes        string  `json:"notes"`
}

func computeMaterialTotal(qty, price, explicitTotal float64) float64 {
	if qty < 0 {
		qty = 0
	}
	if price < 0 {
		price = 0
	}
	if qty > 0 && price > 0 {
		return math.Round(qty * price)
	}
	if explicitTotal > 0 {
		return math.Round(explicitTotal)
	}
	return 0
}

func normalizeDeliveryInput(in *deliveryInput) float64 {
	in.DeliveryDate = strings.TrimSpace(in.DeliveryDate)
	if in.DeliveryDate == "" {
		in.DeliveryDate = time.Now().Format("2006-01-02")
	}
	in.Description = strings.TrimSpace(in.Description)
	in.PlateNumber = strings.ToUpper(strings.TrimSpace(in.PlateNumber))
	in.Unit = strings.ToUpper(strings.TrimSpace(in.Unit))
	if in.Unit == "" {
		in.Unit = "TON"
	}
	in.Notes = strings.TrimSpace(in.Notes)

	in.AbuBatuTotal = computeMaterialTotal(in.AbuBatuQty, in.AbuBatuPrice, in.AbuBatuTotal)
	in.MediumTotal = computeMaterialTotal(in.MediumQty, in.MediumPrice, in.MediumTotal)
	in.Split12Total = computeMaterialTotal(in.Split12Qty, in.Split12Price, in.Split12Total)
	in.Split11Total = computeMaterialTotal(in.Split11Qty, in.Split11Price, in.Split11Total)

	return in.AbuBatuTotal + in.MediumTotal + in.Split12Total + in.Split11Total
}

func (a *App) ListDeliveries(w http.ResponseWriter, r *http.Request) {
	month := strings.TrimSpace(r.URL.Query().Get("month"))
	startDate := strings.TrimSpace(r.URL.Query().Get("start_date"))
	endDate := strings.TrimSpace(r.URL.Query().Get("end_date"))
	material := strings.ToUpper(strings.TrimSpace(r.URL.Query().Get("material")))
	q := strings.ToLower(strings.TrimSpace(r.URL.Query().Get("q")))

	condSQL, condArgs, _, periodLabel := buildDateRangeFilter("delivery_date", month, startDate, endDate)

	query := `
		SELECT id, delivery_date, description, plate_number, unit,
		       abu_batu_qty, abu_batu_price, abu_batu_total,
		       medium_qty, medium_price, medium_total,
		       split12_qty, split12_price, split12_total,
		       split11_qty, split11_price, split11_total,
		       grand_total, notes, created_at
		FROM delivery_records
		WHERE 1=1` + condSQL + `
		ORDER BY delivery_date ASC, id ASC
	`

	rows, err := a.DB.Query(a.q(query), condArgs...)
	if err != nil {
		writeError(w, http.StatusInternalServerError, "Gagal mengambil data pengiriman")
		return
	}
	defer rows.Close()

	list := []models.DeliveryRecord{}
	var sumAbuQty, sumAbuTotal float64
	var sumMedQty, sumMedTotal float64
	var sumS12Qty, sumS12Total float64
	var sumS11Qty, sumS11Total float64
	var sumGrandTotal float64

	rowNo := 0
	for rows.Next() {
		var rec models.DeliveryRecord
		if err := rows.Scan(
			&rec.ID, &rec.DeliveryDate, &rec.Description, &rec.PlateNumber, &rec.Unit,
			&rec.AbuBatuQty, &rec.AbuBatuPrice, &rec.AbuBatuTotal,
			&rec.MediumQty, &rec.MediumPrice, &rec.MediumTotal,
			&rec.Split12Qty, &rec.Split12Price, &rec.Split12Total,
			&rec.Split11Qty, &rec.Split11Price, &rec.Split11Total,
			&rec.GrandTotal, &rec.Notes, &rec.CreatedAt,
		); err != nil {
			writeError(w, http.StatusInternalServerError, "Gagal membaca catatan pengiriman")
			return
		}

		if material != "" {
			switch material {
			case "ABU_BATU":
				if rec.AbuBatuQty <= 0 && rec.AbuBatuTotal <= 0 {
					continue
				}
			case "MEDIUM":
				if rec.MediumQty <= 0 && rec.MediumTotal <= 0 {
					continue
				}
			case "SPLIT_12":
				if rec.Split12Qty <= 0 && rec.Split12Total <= 0 {
					continue
				}
			case "SPLIT_11":
				if rec.Split11Qty <= 0 && rec.Split11Total <= 0 {
					continue
				}
			}
		}

		if q != "" {
			haystack := strings.ToLower(rec.Description + " " + rec.PlateNumber + " " + rec.Unit + " " + rec.Notes + " " + rec.DeliveryDate)
			if !strings.Contains(haystack, q) {
				continue
			}
		}

		rowNo++
		rec.RowNo = rowNo
		list = append(list, rec)

		sumAbuQty += rec.AbuBatuQty
		sumAbuTotal += rec.AbuBatuTotal
		sumMedQty += rec.MediumQty
		sumMedTotal += rec.MediumTotal
		sumS12Qty += rec.Split12Qty
		sumS12Total += rec.Split12Total
		sumS11Qty += rec.Split11Qty
		sumS11Total += rec.Split11Total
		sumGrandTotal += rec.GrandTotal
	}

	writeJSON(w, http.StatusOK, "", map[string]any{
		"period": periodLabel,
		"items":  list,
		"summary": map[string]any{
			"total_trips":    len(list),
			"abu_batu_qty":   sumAbuQty,
			"abu_batu_total": sumAbuTotal,
			"medium_qty":     sumMedQty,
			"medium_total":   sumMedTotal,
			"split12_qty":    sumS12Qty,
			"split12_total":  sumS12Total,
			"split11_qty":    sumS11Qty,
			"split11_total":  sumS11Total,
			"total_qty":      sumAbuQty + sumMedQty + sumS12Qty + sumS11Qty,
			"grand_total":    sumGrandTotal,
		},
	})
}

func (a *App) CreateDelivery(w http.ResponseWriter, r *http.Request) {
	var req deliveryInput
	if err := decodeJSON(r, &req); err != nil {
		writeError(w, http.StatusBadRequest, "Format data pengiriman tidak valid")
		return
	}

	grandTotal := normalizeDeliveryInput(&req)
	if req.Description == "" {
		writeError(w, http.StatusBadRequest, "Keterangan pengiriman (contoh: AMP - Dani) wajib diisi")
		return
	}
	if req.AbuBatuQty <= 0 && req.MediumQty <= 0 && req.Split12Qty <= 0 && req.Split11Qty <= 0 && grandTotal <= 0 {
		writeError(w, http.StatusBadRequest, "Minimal isi satu jenis material (Abu Batu, Medium, 1-2, atau 1-1)")
		return
	}

	var userID any
	if claims, ok := auth.UserFromContext(r.Context()); ok {
		userID = claims.UserID
	}

	id, err := a.Store.InsertAndGetID(
		a.DB,
		`INSERT INTO delivery_records (
			delivery_date, description, plate_number, unit,
			abu_batu_qty, abu_batu_price, abu_batu_total,
			medium_qty, medium_price, medium_total,
			split12_qty, split12_price, split12_total,
			split11_qty, split11_price, split11_total,
			grand_total, notes, created_by
		) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
		req.DeliveryDate, req.Description, req.PlateNumber, req.Unit,
		req.AbuBatuQty, req.AbuBatuPrice, req.AbuBatuTotal,
		req.MediumQty, req.MediumPrice, req.MediumTotal,
		req.Split12Qty, req.Split12Price, req.Split12Total,
		req.Split11Qty, req.Split11Price, req.Split11Total,
		grandTotal, req.Notes, userID,
	)
	if err != nil {
		writeError(w, http.StatusInternalServerError, "Gagal menyimpan catatan pengiriman")
		return
	}

	writeJSON(w, http.StatusCreated, "Catatan pengiriman berhasil disimpan!", map[string]any{"id": id})
}

func (a *App) UpdateDelivery(w http.ResponseWriter, r *http.Request) {
	id, err := parsePathID(r)
	if err != nil {
		writeError(w, http.StatusBadRequest, err.Error())
		return
	}

	var req deliveryInput
	if err := decodeJSON(r, &req); err != nil {
		writeError(w, http.StatusBadRequest, "Format data edit pengiriman tidak valid")
		return
	}

	grandTotal := normalizeDeliveryInput(&req)
	if req.Description == "" {
		writeError(w, http.StatusBadRequest, "Keterangan pengiriman wajib diisi")
		return
	}

	res, err := a.DB.Exec(a.q(`
		UPDATE delivery_records
		SET delivery_date = ?, description = ?, plate_number = ?, unit = ?,
		    abu_batu_qty = ?, abu_batu_price = ?, abu_batu_total = ?,
		    medium_qty = ?, medium_price = ?, medium_total = ?,
		    split12_qty = ?, split12_price = ?, split12_total = ?,
		    split11_qty = ?, split11_price = ?, split11_total = ?,
		    grand_total = ?, notes = ?
		WHERE id = ?`),
		req.DeliveryDate, req.Description, req.PlateNumber, req.Unit,
		req.AbuBatuQty, req.AbuBatuPrice, req.AbuBatuTotal,
		req.MediumQty, req.MediumPrice, req.MediumTotal,
		req.Split12Qty, req.Split12Price, req.Split12Total,
		req.Split11Qty, req.Split11Price, req.Split11Total,
		grandTotal, req.Notes, id,
	)
	if err != nil {
		writeError(w, http.StatusInternalServerError, "Gagal memperbarui catatan pengiriman")
		return
	}
	if n, _ := res.RowsAffected(); n == 0 {
		writeError(w, http.StatusNotFound, "Data pengiriman tidak ditemukan")
		return
	}

	writeJSON(w, http.StatusOK, "Catatan pengiriman berhasil diperbarui!", nil)
}

func (a *App) ImportDeliveries(w http.ResponseWriter, r *http.Request) {
	var req struct {
		Rows []deliveryInput `json:"rows"`
	}
	if err := decodeJSON(r, &req); err != nil || len(req.Rows) == 0 {
		writeError(w, http.StatusBadRequest, "Data impor pengiriman kosong atau format tidak valid")
		return
	}

	var userID any
	if claims, ok := auth.UserFromContext(r.Context()); ok {
		userID = claims.UserID
	}

	tx, err := a.DB.Begin()
	if err != nil {
		writeError(w, http.StatusInternalServerError, "Gagal memulai impor pengiriman")
		return
	}
	defer tx.Rollback()

	inserted := 0
	for i := range req.Rows {
		row := req.Rows[i]
		grandTotal := normalizeDeliveryInput(&row)
		if row.Description == "" {
			continue
		}
		if row.AbuBatuQty <= 0 && row.MediumQty <= 0 && row.Split12Qty <= 0 && row.Split11Qty <= 0 && grandTotal <= 0 {
			continue
		}
		if _, err := tx.Exec(a.q(`
			INSERT INTO delivery_records (
				delivery_date, description, plate_number, unit,
				abu_batu_qty, abu_batu_price, abu_batu_total,
				medium_qty, medium_price, medium_total,
				split12_qty, split12_price, split12_total,
				split11_qty, split11_price, split11_total,
				grand_total, notes, created_by
			) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`),
			row.DeliveryDate, row.Description, row.PlateNumber, row.Unit,
			row.AbuBatuQty, row.AbuBatuPrice, row.AbuBatuTotal,
			row.MediumQty, row.MediumPrice, row.MediumTotal,
			row.Split12Qty, row.Split12Price, row.Split12Total,
			row.Split11Qty, row.Split11Price, row.Split11Total,
			grandTotal, row.Notes, userID,
		); err == nil {
			inserted++
		}
	}

	if err := tx.Commit(); err != nil {
		writeError(w, http.StatusInternalServerError, "Gagal menyimpan data impor pengiriman")
		return
	}

	writeJSON(w, http.StatusCreated, fmt.Sprintf("%d catatan pengiriman berhasil diimpor!", inserted), map[string]any{"inserted": inserted})
}

func (a *App) DeleteDelivery(w http.ResponseWriter, r *http.Request) {
	id, err := parsePathID(r)
	if err != nil {
		writeError(w, http.StatusBadRequest, err.Error())
		return
	}

	res, err := a.DB.Exec(a.q(`DELETE FROM delivery_records WHERE id = ?`), id)
	if err != nil {
		writeError(w, http.StatusInternalServerError, "Gagal menghapus data pengiriman")
		return
	}
	if n, _ := res.RowsAffected(); n == 0 {
		writeError(w, http.StatusNotFound, "Data pengiriman tidak ditemukan")
		return
	}

	writeJSON(w, http.StatusOK, "Catatan pengiriman berhasil dihapus", nil)
}
