package main

import (
	"os"
	"path/filepath"
	"testing"

	"github.com/stretchr/testify/assert"
)

func TestTakeFiles(t *testing.T) {
	assert := assert.New(t)
	dir := t.TempDir()
	first := filepath.Join(dir, "原始.JSON")
	second := filepath.Join(dir, "second.json")
	text := `{"n":9007199254740993}`
	assert.NoError(os.WriteFile(first, []byte("\uFEFF"+text), 0600))
	assert.NoError(os.WriteFile(second, []byte("{}"), 0600))

	var service FileService
	service.enqueue([]string{first, second})
	service.enqueue([]string{second})
	assert.Equal([][]OpenedFile{
		{{Name: "原始.JSON", Text: text}, {Name: "second.json", Text: "{}"}},
		{{Name: "second.json", Text: "{}"}},
	}, service.TakeFiles())
	assert.Empty(service.TakeFiles())
}

func TestReadFileErrors(t *testing.T) {
	assert := assert.New(t)
	dir := t.TempDir()
	invalid := filepath.Join(dir, "invalid.yaml")
	assert.NoError(os.WriteFile(invalid, []byte{0xff}, 0600))
	for _, path := range []string{invalid, filepath.Join(dir, "missing.json"), "unsupported.bin"} {
		file := readOpenedFile(path)
		assert.NotEmpty(file.Error)
		assert.Empty(file.Text)
	}
}
