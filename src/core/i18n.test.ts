import {describe, expect, it} from "vitest";
import {DICTS, I18N_KEYS, translate} from "./i18n";

describe("i18n", () => {
	it("has the same non-empty key set in English and Chinese", () => {
		const enKeys = Object.keys(DICTS.en).sort();
		const zhKeys = Object.keys(DICTS.zh).sort();
		expect(zhKeys).toEqual(enKeys);
		expect(enKeys.length).toBeGreaterThan(150);
		for (const key of enKeys){
			expect(DICTS.en[key].trim().length, `en:${key}`).toBeGreaterThan(0);
			expect(DICTS.zh[key].trim().length, `zh:${key}`).toBeGreaterThan(0);
		}
	});
	it("keeps placeholders identical across languages", () => {
		const placeholders = (s: string): string[] => [...s.matchAll(/\{(\w+)\}/g)].map(m => m[1]).sort();
		for (const key of I18N_KEYS){
			expect(placeholders(DICTS.zh[key]), `placeholders in ${key}`).toEqual(placeholders(DICTS.en[key]));
		}
	});
	it("interpolates parameters and falls back gracefully", () => {
		expect(translate("en", "toast.nodeAwake", {a: 2, b: 4})).toBe("Seal awakened (2/4)");
		expect(translate("zh", "toast.nodeAwake", {a: 2, b: 4})).toBe("符印苏醒（2/4）");
		expect(translate("en", "missing.key")).toBe("missing.key");
		expect(translate("zh", "banner.restored", {realm: "X"})).toContain("X");
	});
	it("translates every realm, element, reaction, trail and page", () => {
		for (const id of ["hub", "verdant", "emberfall", "tidewreck", "stormpeak", "frostvault", "stonewake", "skyreach"]){
			for (const lang of ["en", "zh"] as const){
				expect(DICTS[lang][`realm.${id}.name`]).toBeTruthy();
				expect(DICTS[lang][`realm.${id}.line`]).toBeTruthy();
				expect(DICTS[lang][`realm.${id}.restoredLine`]).toBeTruthy();
			}
		}
		for (const name of ["Steamburst", "Frostburn", "Sparkflare", "Chillshock", "Voltflow", "Galeweave", "Stoneguard", "Wildfire", "Icebind", "Lifeburst", "Growthspark", "Shockbloom", "Wildgrowth", "Flamebloom", "Surgebloom"]){
			for (const lang of ["en", "zh"] as const){
				expect(DICTS[lang][`reaction.${name}`], `${lang} reaction.${name}`).toBeTruthy();
				expect(DICTS[lang][`effect.${name}`], `${lang} effect.${name}`).toBeTruthy();
			}
		}
		for (const page of ["firstSpark", "gopher", "lantern", "aurora", "oldWays"]){
			for (const lang of ["en", "zh"] as const){
				expect(DICTS[lang][`page.${page}.title`]).toBeTruthy();
				expect(DICTS[lang][`page.${page}.text`]).toBeTruthy();
			}
		}
	});
});
