package main

import (
	"context"
	"encoding/json"
	"errors"
	"log"
	"os"
	"path/filepath"
	"time"

	"github.com/egoist/mygo"
)

func workspacePath() (string, error) {
	home, err := os.UserHomeDir()
	if err != nil {
		return "", err
	}
	return filepath.Join(home, ".cache", "devbox", "workspace.json"), nil
}

func (DefaultService) LoadWorkspace() (string, error) {
	path, err := workspacePath()
	if err != nil {
		return "", err
	}
	data, err := os.ReadFile(path)
	if errors.Is(err, os.ErrNotExist) {
		return "", nil
	}
	return string(data), err
}

func saveWorkspace(data string) error {
	if !json.Valid([]byte(data)) {
		return errors.New("invalid workspace JSON")
	}
	path, err := workspacePath()
	if err != nil {
		return err
	}
	dir := filepath.Dir(path)
	if err := os.MkdirAll(dir, 0700); err != nil {
		return err
	}
	// Replace the previous snapshot only after the complete write succeeds.
	file, err := os.CreateTemp(dir, ".workspace-*")
	if err != nil {
		return err
	}
	defer os.Remove(file.Name())
	_, writeErr := file.WriteString(data)
	closeErr := file.Close()
	if writeErr != nil {
		return writeErr
	}
	if closeErr != nil {
		return closeErr
	}
	return os.Rename(file.Name(), path)
}

func flushBeforeClose(window *mygo.Window) {
	const where = "flushBeforeClose"
	closing := false
	window.OnClose(func(event *mygo.CloseEvent) {
		event.PreventDefault()
		if closing {
			return
		}
		closing = true
		go func() {
			defer window.Destroy()
			ctx, cancel := context.WithTimeout(context.Background(), 30*time.Second)
			defer cancel()
			snapshot, err := window.Page().EvalContext(ctx, "window.snapshotWorkspace?.()")
			if data, ok := snapshot.(string); ok && err == nil {
				err = saveWorkspace(data)
			}
			if err != nil {
				log.Printf("[%s] workspace save failed, err=%+v", where, err)
			}
		}()
	})
}
