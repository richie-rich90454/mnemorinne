//go:build wails && !server

// Command mnemorinne is the Wails v3 desktop/mobile entry point.
// The default `go build .` target (main.go) remains the standard pure-Go server;
// this entry is selected by the Wails Taskfiles through the `wails` build tag.
package main

import (
	"log"

	"github.com/richie-rich90454/mnemorinne/internal/app"
	"github.com/wailsapp/wails/v3/pkg/application"
)

var version = "2.0.0"

func main() {
	native := app.NewNativeService(version)

	wailsApp := application.New(application.Options{
		Name:        "Mnemorinne: The World We Left Behind",
		Description: "A living-world elemental flight adventure.",
		Services: []application.Service{
			application.NewService(native),
		},
		Assets: application.AssetOptions{
			Handler: application.AssetFileServerFS(distFS),
		},
		Mac: application.MacOptions{
			ApplicationShouldTerminateAfterLastWindowClosed: true,
		},
		IOS: application.IOSOptions{
			DisableScroll:                   true,
			DisableBounce:                   true,
			DisableScrollIndicators:         true,
			EnableInlineMediaPlayback:       true,
			EnableAutoplayWithoutUserAction: true,
			BackgroundColour:                application.NewRGB(7, 9, 22),
		},
		Android: application.AndroidOptions{
			DisableScroll:     true,
			DisableOverscroll: true,
			BackgroundColour:  application.NewRGB(7, 9, 22),
		},
	})

	wailsApp.Window.NewWithOptions(application.WebviewWindowOptions{
		Title:            "Mnemorinne: The World We Left Behind",
		Width:            1440,
		Height:           900,
		MinWidth:         960,
		MinHeight:        600,
		BackgroundColour: application.NewRGB(7, 9, 22),
		URL:              "/",
	})

	if err := wailsApp.Run(); err != nil {
		log.Fatal(err)
	}
}
