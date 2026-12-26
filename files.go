package main

import (
	"os"
	"path/filepath"
	"strings"
	"sync"
	"unicode/utf8"

	"github.com/egoist/mygo"
)

type OpenedFile struct {
	Name  string `json:"name"`
	Text  string `json:"text"`
	Error string `json:"error"`
}

// Finder can deliver a batch before the window or its page exists.
type FileService struct {
	mu      sync.Mutex
	pending [][]string
}

var FilesPending = mygo.NewEvent[bool]("filesPending")

func (s *FileService) enqueue(paths []string) {
	s.mu.Lock()
	defer s.mu.Unlock()
	s.pending = append(s.pending, paths)
}

// TakeFiles only reads paths supplied by the OS, off the main thread.
func (s *FileService) TakeFiles() [][]OpenedFile {
	s.mu.Lock()
	batches := s.pending
	s.pending = nil
	s.mu.Unlock()

	result := make([][]OpenedFile, len(batches))
	for i, paths := range batches {
		for _, path := range paths {
			result[i] = append(result[i], readOpenedFile(path))
		}
	}
	return result
}

func readOpenedFile(path string) OpenedFile {
	file := OpenedFile{Name: filepath.Base(path)}
	switch strings.ToLower(filepath.Ext(path)) {
	case ".json", ".yaml", ".yml", ".mmd", ".mermaid", ".md", ".markdown":
	default:
		file.Error = "不支持的文件类型"
		return file
	}
	info, err := os.Stat(path)
	if err != nil || !info.Mode().IsRegular() {
		file.Error = "无法打开文件"
		return file
	}
	data, err := os.ReadFile(path)
	if err != nil {
		file.Error = "读取失败"
	} else if !utf8.Valid(data) {
		file.Error = "请使用 UTF-8 编码"
	} else {
		file.Text = strings.TrimPrefix(string(data), "\uFEFF")
	}
	return file
}
