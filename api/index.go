package handler

import (
	"net/http"
	"sync"

	"saldo-q/internal/router"
)

var (
	once    sync.Once
	appMux  http.Handler
	initErr error
)

// Handler is the Vercel Go Serverless Function entrypoint for /api/* routes.
func Handler(w http.ResponseWriter, r *http.Request) {
	once.Do(func() {
		appMux, _, initErr = router.NewAppHandler()
	})
	if initErr != nil {
		http.Error(w, "Saldo-Q server initialization failed: "+initErr.Error(), http.StatusInternalServerError)
		return
	}
	appMux.ServeHTTP(w, r)
}
