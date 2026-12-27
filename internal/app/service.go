// Package app exposes small native capabilities to the Wails webview through
// generated bindings. Everything here is optional: the web/static game runs
// without any Wails bridge.
package app

import "runtime"

// Info describes the native host.
type Info struct {
	Platform string `json:"platform"`
	OS       string `json:"os"`
	Arch     string `json:"arch"`
	Version  string `json:"version"`
	Mobile   bool   `json:"mobile"`
}

// NativeService is bound to the frontend by the Wails desktop/mobile entries.
type NativeService struct {
	version string
}

// NewNativeService creates the bound native service.
func NewNativeService(version string) *NativeService {
	return &NativeService{version: version}
}

// Platform reports the native host running the app.
func (s *NativeService) Platform() Info {
	return Info{
		Platform: "wails",
		OS:       runtime.GOOS,
		Arch:     runtime.GOARCH,
		Version:  s.version,
		Mobile:   runtime.GOOS == "android" || runtime.GOOS == "ios",
	}
}

// Haptic triggers a lightweight native haptic where supported. Kinds:
// light, medium, heavy, selection, success, warning, error. No-op on desktop.
func (s *NativeService) Haptic(kind string) {
	triggerHaptic(kind)
}
