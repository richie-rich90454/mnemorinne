//go:build android

package app

import "github.com/wailsapp/wails/v3/pkg/application"

func triggerHaptic(kind string) {
	strength := "light"
	switch kind {
	case "medium", "selection", "success":
		strength = "medium"
	case "heavy", "warning", "error":
		strength = "heavy"
	}
	application.Android.Haptic(strength)
}
