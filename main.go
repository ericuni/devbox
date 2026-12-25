package main

import (
	"log"
	"runtime"

	"github.com/egoist/mygo"
)

// DefaultService is callable from the frontend: `mygo generate` turns its methods
// into typed TypeScript functions in src/mygo.ts.
type DefaultService struct{}

// CopyText writes text to the native system clipboard.
func (DefaultService) CopyText(text string) {
	mygo.Clipboard.WriteText(text)
}

// ReadText reads text from the native system clipboard.
func (DefaultService) ReadText() string {
	return mygo.Clipboard.ReadText()
}

// SystemInfo describes the machine the app runs on.
type SystemInfo struct {
	OS        string `json:"os"`
	Arch      string `json:"arch"`
	GoVersion string `json:"goVersion"`
}

// Info returns information about the system.
func (DefaultService) Info() SystemInfo {
	return SystemInfo{OS: runtime.GOOS, Arch: runtime.GOARCH, GoVersion: runtime.Version()}
}

func main() {
	const where = "main"
	mygo.Bind(DefaultService{})
	mygo.Bind(JSONTool{})

	mygo.App.WhenReady(func() {
		window := mygo.NewWindow(mygo.WindowOptions{
			Title:           "devbox",
			Width:           960,
			Height:          640,
			MinWidth:        720,
			MinHeight:       580,
			BackgroundColor: "light-dark(#f6f7f9, #0f1115)", // the page's --bg in src/style.css
			// Opens where the user left it last time.
			StateKey: "main",
			// The frontend: devUrl during `mygo dev`, frontendDist
			// embedded by `mygo build` otherwise (see mygo.json).
			URL: "/",
		})
		flushBeforeClose(window)
	})
	if err := mygo.App.Run(); err != nil {
		log.Fatalf("[%s] app failed, err=%+v", where, err)
	}
}
