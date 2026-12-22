export const examples = {
  "流程图": `flowchart TD
    A[提交订单] --> B{支付成功?}
    B -->|是| C[发货]
    B -->|否| D[重新支付]`,
  "时序图": `sequenceDiagram
    用户->>服务端: 查询订单
    服务端-->>用户: 返回订单详情`,
  "类图": `classDiagram
    Order "1" *-- "1..*" Item
    Order : +String id
    Item : +int quantity`,
  "状态图": `stateDiagram-v2
    [*] --> Pending
    Pending --> Paid
    Paid --> [*]`,
  "ER 图": `erDiagram
    CUSTOMER ||--o{ ORDER : places
    ORDER ||--|{ ITEM : contains`,
  "甘特图": `gantt
    dateFormat YYYY-MM-DD
    section 开发
    设计 :a, 2026-01-01, 3d
    实现 :after a, 5d`,
  "思维导图": `mindmap
  root((项目))
    需求
    开发
      前端
      后端
    测试`,
  "饼图": `pie title 订单状态
    "已支付" : 75
    "待支付" : 25`,
  "Git 分支图": `gitGraph
    commit
    branch feature
    commit
    checkout main
    merge feature`,
};

function cleanSource(text: string) {
  const terminalWarning = /^This Mermaid diagram exceeds the terminal renderer's size limits\.[ \t]*\n/;
  return text.trim().replace(terminalWarning, "").trim();
}

// 纯流程图中的 ~~~ 是不可见连线. 仅检查图表声明, 避免匹配 Markdown 正文中的示例.
function isFlowchart(text: string) {
  const body = text.replace(/^---[ \t]*\n[\s\S]*?\n---[ \t]*\n/, "");
  const declaration = body.split("\n").find(line => line.trim() && !line.trimStart().startsWith("%%"));
  return /^\s*(?:flowchart|graph)\s+(?:TD|TB|BT|LR|RL)\b/i.test(declaration ?? "");
}

// 按围栏配对, 跳过其他语言代码块中用来演示的 Mermaid 示例.
export function diagramSources(input: string): string[] {
  const text = input.replace(/\r\n?/g, "\n");
  const raw = cleanSource(text);
  if (!raw) return [];
  if (raw.includes("~~~") && isFlowchart(raw)) return [raw];
  const lines = text.split("\n");
  const diagrams: string[] = [];
  let hasFence = false;
  for (let i = 0; i < lines.length; i++) {
    const opening = lines[i]!.match(/^[ \t]*(?:(?:[-+*]|\d{1,9}[.)])[ \t]+)?(`{3,}|~{3,})(.*)$/);
    if (!opening) continue;
    const fence = opening[1]!;
    const info = opening[2]!.trimStart();
    // 反引号围栏的信息字符串不能包含反引号, 波浪线围栏没有此限制.
    if (fence.startsWith("`") && info.includes("`")) continue;
    hasFence = true;
    const indent = opening[0].indexOf(fence);
    const start = i + 1;
    while (++i < lines.length) {
      const line = lines[i]!.trim();
      if (line.startsWith(fence) && line === fence[0]!.repeat(line.length)) break;
    }
    if (/^mermaid(?:\s|$)/i.test(info)) {
      // 每行最多去掉开围栏的缩进, 保留图表和 YAML 内部的相对缩进.
      const body = lines.slice(start, i).map(line => {
        const leading = line.length - line.trimStart().length;
        return line.slice(Math.min(indent, leading));
      });
      const code = cleanSource(body.join("\n"));
      if (code) diagrams.push(code);
    }
  }
  return hasFence ? diagrams : [raw];
}
