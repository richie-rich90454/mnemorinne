// Package gamecore holds the pure-Go, deterministic rules for Mnemorinne: The World We Left Behind
// that the online server verifies: elemental reactions, daily seeds, and the Trial simulator.
package gamecore

import (
	"strings"
	"time"
)

// Element identifiers used by reactions and Trial orbs.
const (
	ElementPyra   = "pyra"
	ElementAqua   = "aqua"
	ElementVoltis = "voltis"
	ElementFlora  = "flora"
	ElementGlacia = "glacia"
	ElementTerra  = "terra"
	ElementAero   = "aero"
)

// Elements lists every element in the canonical order used by orb spawning.
var Elements = []string{
	ElementPyra, ElementAqua, ElementVoltis, ElementFlora, ElementGlacia, ElementTerra, ElementAero,
}

type reactionPair struct {
	first, second string
}

// trialReactions maps ordered (first, second) element pairs to reaction names.
// Only base-pair reactions occur in Trials (crafted products never appear as orbs).
var trialReactions = map[reactionPair]string{
	{ElementPyra, ElementAqua}:     "Steamburst",
	{ElementAqua, ElementPyra}:     "Steamburst",
	{ElementPyra, ElementGlacia}:   "Frostburn",
	{ElementGlacia, ElementPyra}:   "Frostburn",
	{ElementVoltis, ElementPyra}:   "Sparkflare",
	{ElementPyra, ElementVoltis}:   "Sparkflare",
	{ElementVoltis, ElementGlacia}: "Chillshock",
	{ElementGlacia, ElementVoltis}: "Chillshock",
	{ElementVoltis, ElementAqua}:   "Voltflow",
	{ElementAqua, ElementVoltis}:   "Voltflow",
	{ElementAero, ElementPyra}:     "Galeweave",
	{ElementAero, ElementAqua}:     "Galeweave",
	{ElementAero, ElementVoltis}:   "Galeweave",
	{ElementAero, ElementGlacia}:   "Galeweave",
	{ElementTerra, ElementPyra}:    "Stoneguard",
	{ElementTerra, ElementAqua}:    "Stoneguard",
	{ElementTerra, ElementVoltis}:  "Stoneguard",
	{ElementTerra, ElementGlacia}:  "Stoneguard",
	{ElementPyra, ElementFlora}:    "Wildfire",
	{ElementFlora, ElementPyra}:    "Wildfire",
	{ElementAqua, ElementGlacia}:   "Icebind",
	{ElementGlacia, ElementAqua}:   "Icebind",
	{ElementAqua, ElementFlora}:    "Lifeburst",
	{ElementFlora, ElementAqua}:    "Lifeburst",
	{ElementFlora, ElementVoltis}:  "Growthspark",
	{ElementVoltis, ElementFlora}:  "Growthspark",
}

// TrialBonuses maps each Trial reaction name to the flat bonus points it awards.
var TrialBonuses = map[string]int{
	"Steamburst":  30,
	"Frostburn":   30,
	"Sparkflare":  40,
	"Wildfire":    25,
	"Lifeburst":   25,
	"Icebind":     20,
	"Voltflow":    25,
	"Chillshock":  25,
	"Growthspark": 30,
	"Galeweave":   20,
	"Stoneguard":  20,
}

// ReactionFor returns the ordered Trial reaction produced by first followed by second.
// Element names are matched case-insensitively.
func ReactionFor(first, second string) (string, bool) {
	name, ok := trialReactions[reactionPair{
		first:  strings.ToLower(strings.TrimSpace(first)),
		second: strings.ToLower(strings.TrimSpace(second)),
	}]
	return name, ok
}

func fnv1a32(s string) uint32 {
	h := uint32(2166136261)
	for i := 0; i < len(s); i++ {
		h ^= uint32(s[i])
		h *= 16777619
	}
	if h == 0 {
		return 1
	}
	return h
}

// SeedForDate derives the stable, non-zero seed for a UTC calendar date (YYYY-MM-DD).
func SeedForDate(date time.Time) uint32 {
	return fnv1a32("mnemorinne-daily-" + date.UTC().Format("2006-01-02"))
}

// DailyTrial returns the UTC daily trial ID ("daily-YYYY-MM-DD") and its seed for now.
func DailyTrial(now time.Time) (trialID string, seed uint32) {
	utc := now.UTC()
	return "daily-" + utc.Format("2006-01-02"), SeedForDate(utc)
}
