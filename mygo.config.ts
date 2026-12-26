import { defineConfig } from "mygo-cli";

export default defineConfig({
  name: "devbox",
  identifier: "com.example.devbox",
  version: "0.1.3",
  fileAssociations: [
    { ext: ["json"], name: "JSON", mimeType: "application/json", role: "Viewer" },
    { ext: ["yaml", "yml"], name: "YAML", mimeType: "application/yaml", role: "Viewer" },
    { ext: ["mmd", "mermaid"], name: "Mermaid", mimeType: "text/x-mermaid", role: "Viewer" },
    { ext: ["md", "markdown"], name: "Markdown", mimeType: "text/markdown", role: "Viewer" },
  ],
  // `mygo dev` runs devCommand and loads devUrl; `mygo build` runs
  // buildCommand and embeds frontendDist into the app.
  devUrl: "http://localhost:5173",
  devCommand: "bun run dev:web",
  buildCommand: "bun run build:web",
  frontendDist: "dist",
  bindings: "src/mygo.ts",
  out: "build",
});
