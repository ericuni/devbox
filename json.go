package main

import (
	"bytes"
	"context"
	"encoding/json"
	"fmt"
	"strings"
	"time"

	"github.com/itchyny/gojq"
)

type JSONTool struct{}

// Query executes jq on JSON prepared by the frontend.
func (JSONTool) Query(ctx context.Context, source string, query string) (string, error) {
	if !json.Valid([]byte(source)) {
		return "", fmt.Errorf("请输入有效的单个 JSON 值")
	}
	parsed, err := gojq.Parse(query)
	if err != nil {
		return "", fmt.Errorf("jq 语法错误: %w", err)
	}
	code, err := gojq.Compile(parsed)
	if err != nil {
		return "", fmt.Errorf("jq 编译失败: %w", err)
	}
	var input any
	decoder := json.NewDecoder(strings.NewReader(source))
	decoder.UseNumber()
	if err := decoder.Decode(&input); err != nil {
		return "", err
	}
	ctx, cancel := context.WithTimeout(ctx, 2*time.Second)
	defer cancel()
	iter := code.RunWithContext(ctx, input)
	var output strings.Builder
	// jq 查询可以产生零个或多个结果, 例如 .users[], 因此需要循环读取迭代器直到结束.
	// 每次 Next 返回一个完整结果, 数组也算一个结果, 并非遍历结果中的字段或元素.
	for count := 0; ; count++ {
		value, ok := iter.Next()
		if !ok {
			break
		}
		if err, ok := value.(error); ok {
			if halt, ok := err.(*gojq.HaltError); ok && halt.Value() == nil {
				break
			}
			return "", fmt.Errorf("jq 执行失败: %w", err)
		}
		if count >= 10000 {
			return "", fmt.Errorf("jq 结果超过 10000 条, 请缩小查询范围")
		}
		encoded, err := gojq.Marshal(value)
		if err != nil {
			return "", err
		}
		formatted, err := indentJSON(encoded)
		if err != nil {
			return "", err
		}
		if output.Len()+len(formatted) > 4*1024*1024 {
			return "", fmt.Errorf("jq 结果超过 4 MiB, 请缩小查询范围")
		}
		if count > 0 {
			output.WriteByte('\n')
		}
		output.WriteString(formatted)
	}
	return output.String(), nil
}

func indentJSON(raw []byte) (string, error) {
	var output bytes.Buffer
	err := json.Indent(&output, raw, "", "  ")
	return output.String(), err
}
