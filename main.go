package main

import (
	"context"
	"fmt"
	"log"
	"runtime"
	"time"

	"github.com/egoist/mygo"
)

// Greeter is callable from the frontend: `mygo generate` turns its methods
// into typed TypeScript functions in src/mygo.ts.
type Greeter struct{}

// Greet returns a greeting for name.
func (Greeter) Greet(name string) string {
	if name == "" {
		name = "stranger"
	}
	return "Hello, " + name + "! This message comes from Go."
}

// SystemInfo describes the machine the app runs on.
type SystemInfo struct {
	OS        string `json:"os"`
	Arch      string `json:"arch"`
	GoVersion string `json:"goVersion"`
}

// Info returns information about the system.
func (Greeter) Info() SystemInfo {
	return SystemInfo{OS: runtime.GOOS, Arch: runtime.GOARCH, GoVersion: runtime.Version()}
}

// Stream sends logs until completion or cancellation.
func (Greeter) Stream(ctx context.Context, lines *mygo.Channel[string]) error {
	ticker := time.NewTicker(150 * time.Millisecond)
	defer ticker.Stop()
	for i := 1; i <= 40; i++ {
		select {
		case <-ctx.Done():
			return ctx.Err()
		case now := <-ticker.C:
			if err := lines.Send(fmt.Sprintf("%s  [%02d/40]  Go → Channel → WebView", now.Format("15:04:05.000"), i)); err != nil {
				return err
			}
		}
	}
	return nil
}

// Tick is sent to the page every second.
var Tick = mygo.NewEvent[time.Time]("tick")

func main() {
	const where = "main"
	mygo.Bind(Greeter{})

	mygo.App.WhenReady(func() {
		win := mygo.NewWindow(mygo.WindowOptions{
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
		go func() {
			ticker := time.NewTicker(time.Second)
			defer ticker.Stop()
			for t := range ticker.C {
				if Tick.Emit(win, t) != nil {
					return // the window was closed
				}
			}
		}()
	})
	if err := mygo.App.Run(); err != nil {
		log.Fatalf("[%s] app failed, err=%+v", where, err)
	}
}
