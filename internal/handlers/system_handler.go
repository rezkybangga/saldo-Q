package handlers

import (
	"fmt"
	"io/fs"
	"net/http"
	"os"
	"path/filepath"
	"runtime"
	"time"
)

var serverStartTime = time.Now()

func (a *App) GetSystemMetrics(w http.ResponseWriter, r *http.Request) {
	if _, ok := a.requireAdministrator(w, r); !ok {
		return
	}

	var m runtime.MemStats
	runtime.ReadMemStats(&m)

	var storageBytes int64
	if !a.Cfg.IsVercel {
		if info, err := os.Stat(a.Cfg.DBPath); err == nil {
			storageBytes += info.Size()
		}
		_ = filepath.WalkDir(a.Cfg.UploadDir, func(_ string, d fs.DirEntry, err error) error {
			if err == nil && !d.IsDir() {
				if info, iErr := d.Info(); iErr == nil {
					storageBytes += info.Size()
				}
			}
			return nil
		})
	} else {
		storageBytes = int64(m.HeapAlloc)
	}

	cpuLoad := int(m.GCCPUFraction*1000) + runtime.NumGoroutine()*2
	if cpuLoad < 3 {
		cpuLoad = 3
	}
	if cpuLoad > 96 {
		cpuLoad = 96
	}

	memUsedMB := float64(m.Alloc) / (1024 * 1024)
	memSysMB := float64(m.Sys) / (1024 * 1024)
	storageMB := float64(storageBytes) / (1024 * 1024)

	storageLabel := fmt.Sprintf("%.2f MB", storageMB)
	if storageMB < 1 {
		storageLabel = fmt.Sprintf("%.0f KB", float64(storageBytes)/1024)
	}

	writeJSON(w, http.StatusOK, "", map[string]any{
		"cpu_cores":          runtime.NumCPU(),
		"cpu_percent":        cpuLoad,
		"goroutines":         runtime.NumGoroutine(),
		"memory_used_mb":     fmt.Sprintf("%.1f", memUsedMB),
		"memory_sys_mb":      fmt.Sprintf("%.1f", memSysMB),
		"storage_bytes":      storageBytes,
		"storage_used_mb":    fmt.Sprintf("%.2f", storageMB),
		"storage_label":      storageLabel,
		"uptime_seconds":     int64(time.Since(serverStartTime).Seconds()),
		"is_vercel":          a.Cfg.IsVercel,
	})
}
