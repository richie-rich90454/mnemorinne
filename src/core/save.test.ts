import {describe, expect, it} from "vitest";
import {
	LEGACY_SAVE_KEYS, RECOVERY_KEY_PREFIX, SAVE_KEY, SAVE_VERSION, createDefaultSave, hasProgress, loadSave,
	parseSave, resetEverything, resetJourney, sanitizeSave, serializeSave, storeSave, type SaveData
} from "./save";

class MemStorage{
	private map = new Map<string, string>();
	getItem(k: string): string | null{
		return this.map.has(k) ? this.map.get(k)! : null;
	}
	setItem(k: string, v: string): void{
		this.map.set(k, v);
	}
	removeItem(k: string): void{
		this.map.delete(k);
	}
	keys(): string[]{
		return [...this.map.keys()];
	}
}

describe("save", () => {
	it("creates a clean default save", () => {
		const s = createDefaultSave(false, 1000);
		expect(s.version).toBe(SAVE_VERSION);
		expect(s.started).toBe(false);
		expect(s.world.realms.verdant).toEqual({nodes: [false, false, false, false], restored: false});
		expect(s.world.realms.hub).toEqual({nodes: [], restored: true});
		expect(s.trailsUnlocked).toEqual(["songline"]);
		expect(s.trail).toBe("songline");
		expect(hasProgress(s)).toBe(false);
	});
	it("survives corrupted or hostile JSON", () => {
		for (const raw of ["{not json", "null", "[]", "\"string\"", "42", "{\"world\": 5, \"settings\": []}", ""]){
			const s = parseSave(raw);
			expect(s.version).toBe(SAVE_VERSION);
			expect(s.world.realms.skyreach.nodes).toEqual([false, false, false, false]);
			expect(s.settings.language).toBe("en");
			expect(s.player.realm).toBe("hub");
		}
	});
	it("sanitizes partial saves and out-of-range values", () => {
		const raw = JSON.stringify({
			version: 3, started: true,
			world: {realms: {verdant: {nodes: [true, "yes", true], restored: false}, bogus: {nodes: [true]}}, eggs: {firstSpark: true, gopher: 1}},
			discovered: {reactions: ["Steamburst", "NotAReaction", "Steamburst", 5]},
			pages: ["firstSpark", "nope"],
			trailsUnlocked: ["aurora", "hacker", "songline"],
			trail: "hacker",
			player: {realm: "verdant", x: 3500, y: -55},
			settings: {master: 7, music: "loud", sfx: -3, quality: "ultra", language: "zh", keys: {soar: "KeyQ", weave: "KeyQ", dive: "Space"}, soarMode: "toggle"},
			trial: {name: "  ", localBests: {"daily-x": {score: 123.6, at: 5}, bad: 7}, localLeaderboard: {"daily-x": [{name: "A", score: 50, at: 1}, {name: "B", score: 90, at: 2}, null]}},
			arcade: {classicLevel: 99, rushLevel: -4, classicBest: 1234.6, rushBest: "bad", bestEndless: 5000},
			flags: {tutorialSeen: true}
		});
		const s = parseSave(raw);
		expect(s.started).toBe(true);
		expect(s.world.realms.verdant.nodes).toEqual([true, false, true, false]);
		expect(s.world).not.toHaveProperty("realms.bogus");
		expect(Object.keys(s.world.realms).sort()).toEqual(["emberfall", "frostvault", "hub", "skyreach", "stonewake", "stormpeak", "tidewreck", "verdant"]);
		expect(s.discovered.reactions).toEqual(["Steamburst"]);
		expect(s.world.eggs.firstSpark).toBe(true);
		expect(s.world.eggs.gopher).toBe(false);
		expect(s.pages).toEqual(["firstSpark"]);
		// Egg implies its trail, even if trailsUnlocked was missing it.
		expect(s.trailsUnlocked).toContain("firstSpark");
		expect(s.trailsUnlocked).toContain("aurora");
		expect(s.trailsUnlocked).not.toContain("hacker");
		expect(s.trail).toBe("songline");
		expect(s.player.x).toBe(3500);
		expect(s.player.realm).toBe("verdant");
		expect(s.player.y).toBe(110);
		expect(s.settings.master).toBe(1);
		expect(s.settings.music).toBe(0.65);
		expect(s.settings.sfx).toBe(0);
		expect(s.settings.quality).toBe("auto");
		expect(s.settings.language).toBe("zh");
		expect(s.settings.keys.soar).toBe("KeyQ");
		expect(s.settings.keys.weave).not.toBe("KeyQ");
		expect(s.trial.name).toBe("Wanderer");
		expect(s.trial.localBests["daily-x"].score).toBe(124);
		expect(s.trial.localLeaderboard["daily-x"].map(e => e.score)).toEqual([90, 50]);
		expect(s.arcade).toEqual({classicLevel: 4, rushLevel: 1, classicBest: 1235, rushBest: 0, bestEndless: 5000});
		expect(s.flags.tutorialSeen).toBe(true);
	});
	it("migrates a version 1 save", () => {
		const v1 = JSON.stringify({
			version: 1, started: true, realm: "verdant", x: 3210, y: 480,
			nodes: ["verdant-0", "verdant-2", "verdant-99", "nowhere-1", 5],
			reactions: ["Steamburst", "Bogus", "Lifeburst", "Steamburst"]
		});
		const s = parseSave(v1);
		expect(s.version).toBe(SAVE_VERSION);
		expect(s.started).toBe(true);
		expect(s.world.realms.verdant.nodes).toEqual([true, false, true, false]);
		expect(s.discovered.reactions).toEqual(["Steamburst", "Lifeburst"]);
		expect(s.player.x).toBe(3210);
		expect(s.player.realm).toBe("verdant");
		expect(s.pages).toEqual([]);
	});
	it("migrates a flat version 2 save shape", () => {
		const v2 = JSON.stringify({
			version: 2, started: true, reactions: ["Wildfire"], pages: ["gopher"], player: {realm: "hub", x: 120, y: 500}, trail: "gopher"
		});
		const s = sanitizeSave(JSON.parse(v2), createDefaultSave());
		expect(s.version).toBe(SAVE_VERSION);
		expect(s.discovered.reactions).toEqual(["Wildfire"]);
		expect(s.trailsUnlocked).toEqual(["songline", "gopher"]);
		expect(s.trail).toBe("gopher");
	});
	it("keeps restored realms fully noded and active player position consistent", () => {
		const s = parseSave(JSON.stringify({
			version: 3, started: true,
			world: {realms: {verdant: {nodes: [true, false, false, false], restored: true}}},
			player: {realm: "emberfall", x: 7000, y: 500}
		}));
		expect(s.world.realms.verdant.restored).toBe(true);
		expect(s.world.realms.verdant.nodes).toEqual([true, true, true, true]);
		expect(s.player.realm).toBe("emberfall");
		expect(hasProgress(s)).toBe(true);
	});
	it("round-trips through storage and handles blocked storage", () => {
		const storage = new MemStorage();
		const s = createDefaultSave();
		s.started = true;
		s.discovered.reactions.push("Steamburst");
		expect(storeSave(s, storage as unknown as Storage)).toBe(true);
		expect(storage.getItem(SAVE_KEY)).toBe(serializeSave(s));
		expect(storeSave(s, null)).toBe(false);
		// loadSave works with no localStorage in node
		expect(loadSave().version).toBe(SAVE_VERSION);
	});
	describe("Mnemorinne storage migration", () => {
		it("uses the Mnemorinne key and keeps the Lost Realms keys as legacy aliases", () => {
			expect(SAVE_KEY).toBe("mnemorinne.save.v3");
			expect(LEGACY_SAVE_KEYS).toContain("lostrealms.save.v3");
			const legacy = createDefaultSave(false, 5000);
			legacy.started = true;
			legacy.discovered.reactions.push("Steamburst");
			legacy.world.realms.verdant.nodes[0] = true;
			legacy.pages.push("firstSpark");
			legacy.trailsUnlocked.push("firstSpark");
			legacy.trail = "firstSpark";
			legacy.settings.language = "zh";
			legacy.settings.master = 0.35;
			legacy.trial.localBests["daily-2026-12-27"] = {score: 420, at: 77};
			legacy.flags.endingSeen = true;
			const raw = serializeSave(legacy);
			const storage = new MemStorage();
			storage.setItem("lostrealms.save.v3", raw);

			const migrated = loadSave({storage: storage as unknown as Storage});
			expect(migrated.started).toBe(true);
			expect(migrated.discovered.reactions).toEqual(["Steamburst"]);
			expect(migrated.world.realms.verdant.nodes[0]).toBe(true);
			expect(migrated.pages).toContain("firstSpark");
			expect(migrated.trail).toBe("firstSpark");
			expect(migrated.settings.language).toBe("zh");
			expect(migrated.settings.master).toBe(0.35);
			expect(migrated.trial.localBests["daily-2026-12-27"].score).toBe(420);
			expect(migrated.flags.endingSeen).toBe(true);
			expect(storage.getItem(SAVE_KEY)).toBe(serializeSave(migrated));
			expect(storage.getItem("lostrealms.save.v3")).toBe(raw);

			// Idempotent: a second load reads the new key and leaves both values untouched.
			const newRaw = storage.getItem(SAVE_KEY);
			const again = loadSave({storage: storage as unknown as Storage});
			expect(again).toEqual(migrated);
			expect(storage.getItem(SAVE_KEY)).toBe(newRaw);
			expect(storage.getItem("lostrealms.save.v3")).toBe(raw);
		});

		it("prefers the Mnemorinne save when both keys exist", () => {
			const storage = new MemStorage();
			const oldSave = createDefaultSave(false, 1000);
			oldSave.discovered.reactions.push("Wildfire");
			const newSave = createDefaultSave(false, 2000);
			newSave.discovered.reactions.push("Galeweave");
			storage.setItem("lostrealms.save.v3", serializeSave(oldSave));
			storage.setItem(SAVE_KEY, serializeSave(newSave));
			const loaded = loadSave({storage: storage as unknown as Storage});
			expect(loaded.discovered.reactions).toEqual(["Galeweave"]);
		});

		it("recovers a corrupt new save from legacy storage and preserves the corrupt value", () => {
			const storage = new MemStorage();
			const legacy = createDefaultSave(false, 1000);
			legacy.started = true;
			legacy.world.realms.emberfall.restored = true;
			legacy.world.realms.emberfall.nodes = [true, true, true, true];
			storage.setItem(SAVE_KEY, "{corrupt-new");
			storage.setItem("lostrealms.save.v3", serializeSave(legacy));
			const now = 1_700_000_000_000;
			const recovered = loadSave({storage: storage as unknown as Storage, now});
			expect(recovered.started).toBe(true);
			expect(recovered.world.realms.emberfall.restored).toBe(true);
			expect(recovered.world.realms.emberfall.nodes).toEqual([true, true, true, true]);
			const backups = storage.keys().filter(k => k.startsWith(RECOVERY_KEY_PREFIX));
			expect(backups).toHaveLength(1);
			expect(storage.getItem(backups[0])).toBe("{corrupt-new");
			expect(storage.getItem(SAVE_KEY)).toBe(serializeSave(recovered));
			// Repeating the load does not create more backup entries.
			loadSave({storage: storage as unknown as Storage, now: now + 5000});
			expect(storage.keys().filter(k => k.startsWith(RECOVERY_KEY_PREFIX))).toEqual(backups);
		});

		it("migrates older legacy schema shapes under the old key", () => {
			const storage = new MemStorage();
			storage.setItem("lostrealms.save.v1", JSON.stringify({
				version: 1, started: true, realm: "verdant", x: 3210, y: 480,
				nodes: ["verdant-0", "verdant-2"], reactions: ["Steamburst"]
			}));
			const loaded = loadSave({storage: storage as unknown as Storage});
			expect(loaded.version).toBe(SAVE_VERSION);
			expect(loaded.world.realms.verdant.nodes).toEqual([true, false, true, false]);
			expect(loaded.discovered.reactions).toEqual(["Steamburst"]);
			expect(storage.getItem(SAVE_KEY)).toBe(serializeSave(loaded));
			expect(storage.getItem("lostrealms.save.v1")).not.toBeNull();
		});

		it("returns a clean save when no storage or no save exists", () => {
			const storage = new MemStorage();
			expect(loadSave({storage: storage as unknown as Storage}).started).toBe(false);
			expect(storage.keys()).toEqual([]);
			expect(loadSave({storage: null}).version).toBe(SAVE_VERSION);
		});
	});

	it("resets journey progress while keeping settings and trial records", () => {
		const s: SaveData = createDefaultSave();
		s.started = true;
		s.settings.language = "zh";
		s.settings.master = 0.2;
		s.discovered.reactions.push("Sparkflare");
		s.trial.localBests["daily-x"] = {score: 500, at: 1};
		s.arcade.classicLevel = 4;
		s.arcade.bestEndless = 9000;
		s.world.eggs.gopher = true;
		resetJourney(s);
		expect(s.started).toBe(false);
		expect(s.discovered.reactions).toEqual([]);
		expect(s.world.eggs.gopher).toBe(false);
		expect(s.arcade).toEqual({classicLevel: 1, rushLevel: 1, classicBest: 0, rushBest: 0, bestEndless: 0});
		expect(s.settings.language).toBe("zh");
		expect(s.settings.master).toBe(0.2);
		expect(s.trial.localBests["daily-x"].score).toBe(500);
		const fresh = resetEverything(s, false);
		expect(fresh.settings.language).toBe("en");
		expect(fresh.trial.localBests).toEqual({});
	});
});
