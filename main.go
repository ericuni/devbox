package main

import (
	"context"
	"log"
	"time"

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

func logCall(ctx context.Context, call mygo.CallInfo, next func(context.Context) (any, error)) (any, error) {
	const where = "logCall"
	start := time.Now()
	result, err := next(ctx)
	status := "ok"
	if ctx.Err() != nil {
		status = "canceled"
	} else if err != nil {
		status = "failed"
	}
	log.Printf("[%s] IPC completed, method=%s, status=%s, elapsed=%s", where, call.Method, status, time.Since(start))
	return result, err
}

func main() {
	const where = "main"
	if mygo.IsDev() {
		mygo.Intercept(logCall)
	}
	mygo.Bind(DefaultService{})
	mygo.Bind(JSONTool{})
	files := &FileService{}
	mygo.Bind(files)
	var window *mygo.Window
	mygo.App.OnOpenFiles(func(paths []string) {
		files.enqueue(paths)
		if window != nil {
			window.Restore()
			window.Focus()
			if err := FilesPending.EmitPage(window.Page(), true); err != nil {
				log.Printf("[%s] file notification failed, err=%+v", where, err)
			}
		}
	})

	mygo.App.WhenReady(func() {
		window = mygo.NewWindow(mygo.WindowOptions{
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
			URL:  "/",
			Page: mygo.PageOptions{HighRefreshRate: true},
		})
		if mygo.IsDev() {
			window.Page().OnConsoleMessage(func(message mygo.ConsoleMessage) {
				if message.Level == mygo.ConsoleError || message.Level == mygo.ConsoleWarn {
					log.Printf("[%s] frontend %s, source=%s:%d:%d, message=%s", where, message.Level, message.URL, message.Line, message.Column, message.Text)
				}
			})
		}
		flushBeforeClose(window)
	})
	if err := mygo.App.Run(); err != nil {
		log.Fatalf("[%s] app failed, err=%+v", where, err)
	}
}
