//go:build ios

package app

import "github.com/wailsapp/wails/v3/pkg/application"

func triggerHaptic(kind string) {
	style := "impact-light"
	switch kind {
	case "medium":
		style = "impact-medium"
	case "heavy":
		style = "impact-heavy"
	case "selection", "success", "warning", "error":
		style = kind
	}
	application.IOS.Haptic(style)
}
