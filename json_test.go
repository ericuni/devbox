package main

import (
	"context"
	"testing"

	"github.com/stretchr/testify/assert"
)

func TestJSONQuery(t *testing.T) {
	assert := assert.New(t)
	tool := JSONTool{}
	for _, tc := range []struct{ source, query, want string }{
		{`{"z":9007199254740993}`, ".z + 1", "9007199254740994"},
		{`{"a":{"a":[3,1]}}`, ".a.a[]", "3\n1"},
		{`[{"n":1},{"n":3}]`, `map(select(.n > 1)) | .[].n`, "3"},
		{`{"x":1}`, "empty", ""},
		{`null`, ".", "null"},
		{`[{"a":1},[2]]`, ".[]", "{\n  \"a\": 1\n}\n[\n  2\n]"},
		{`{"a":"[]"}`, ".a | type", `"string"`},
	} {
		got, err := tool.Query(context.Background(), tc.source, tc.query)
		assert.NoError(err, tc.query)
		assert.Equal(tc.want, got, tc.query)
	}
	for _, tc := range []struct{ source, query string }{
		{`{`, "."}, {`{} {}`, "."}, {`{}`, ".["}, {`null`, ".[]"}, {`null`, "range(10001)"},
	} {
		got, err := tool.Query(context.Background(), tc.source, tc.query)
		assert.Error(err)
		assert.Empty(got)
	}
	ctx, cancel := context.WithCancel(context.Background())
	cancel()
	_, err := tool.Query(ctx, `null`, "def f: f; f")
	assert.Error(err)
}
