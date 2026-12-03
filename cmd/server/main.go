package main

import (
	"log"
	"net/http"

	"saldo-q/internal/config"
	"saldo-q/internal/router"
)

func main() {
	cfg := config.Load()
	handler, store, err := router.NewAppHandler()
	if err != nil {
		log.Fatalf("gagal menginisialisasi server Saldo-Q: %v", err)
	}
	defer store.Conn.Close()

	addr := ":" + cfg.Port
	log.Printf("Saldo-Q Server berjalan di http://localhost%s", addr)
	if err := http.ListenAndServe(addr, handler); err != nil {
		log.Fatal(err)
	}
}
