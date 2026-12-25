package main

import (
	"os"
	"path/filepath"
	"testing"

	"github.com/stretchr/testify/assert"
)

func TestWorkspace(t *testing.T) {
	assert := assert.New(t)
	home := t.TempDir()
	t.Setenv("HOME", home)
	dir := filepath.Join(home, ".cache", "devbox")
	path := filepath.Join(dir, "workspace.json")
	service := DefaultService{}
	data, err := service.LoadWorkspace()
	assert.NoError(err)
	assert.Empty(data)
	assert.NoDirExists(dir)

	first := `{"tool":"json","tools":{"json":{"active":1,"tabs":[{"name":"draft","fields":{"json-source":"{\n"}},{"name":"second","fields":{"json-query":".items","json-sort":true}}]},"yaml":{"active":0,"tabs":[{"name":"example","fields":{"yaml-source":"a: b"}}]}}}`
	assert.NoError(saveWorkspace(first))
	raw, err := os.ReadFile(path)
	assert.NoError(err)
	assert.JSONEq(first, string(raw))
	info, err := os.Stat(path)
	if assert.NoError(err) {
		assert.Equal(os.FileMode(0600), info.Mode().Perm())
	}

	assert.Error(saveWorkspace("{"))
	data, err = service.LoadWorkspace()
	assert.NoError(err)
	assert.JSONEq(first, data)

	second := `{"tool":"time","tools":{"json":{"active":0,"tabs":[{"name":"second","fields":{"json-source":"new"}}]}}}`
	assert.NoError(saveWorkspace(second))
	entries, err := os.ReadDir(dir)
	assert.NoError(err)
	assert.Len(entries, 1)
	assert.FileExists(path)
	data, err = service.LoadWorkspace()
	assert.NoError(err)
	assert.JSONEq(second, data)
}
