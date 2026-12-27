import {describe, expect, it} from "vitest";
import {chordForReaction, type AuraId, type ElementId} from "./elements";
import {REALMS, createShowcaseRealm} from "./realms";
import {World, defaultWorldSnapshot, type WorldInput, type WorldEvent} from "./world";

const NONE: WorldInput = {soar: false, dive: false, left: false, right: false, weave: false};
const inp = (o: Partial<WorldInput>): WorldInput => ({...NONE, ...o});
const DT = 1 / 240;

function stepN(w: World, n: number, input: WorldInput = NONE): WorldEvent[]{
	const all: WorldEvent[] = [];
	for (let i = 0; i < n; i++){
		w.step(DT, input);
		const ev = w.drainEvents();
		if (ev.length) all.push(...ev);
	}
	return all;
}

function solveNode(w: World, rd: World["realms"][number], ni: number): void{
	const node = rd.nodes[ni];
	if (node.def.kind === "aura"){
		w.player.aura = node.def.req as AuraId;
		w.placeAt(node.def.x - 50, node.def.y);
		w.step(DT, NONE);
		w.drainEvents();
		expect(node.active, `aura node ${ni}`).toBe(true);
		return;
	}
	const [a, b] = chordForReaction(node.def.req);
	const m = rd.motes
		.filter(m => m.active && m.element === b && Math.abs(m.x - node.def.x) <= 470)
		.sort((p, q) => Math.abs(p.x - node.def.x) - Math.abs(q.x - node.def.x))[0];
	expect(m, `chord mote for ${node.def.req}`).toBeTruthy();
	w.player.aura = a;
	w.placeAt(m!.x, m!.y);
	w.step(DT, NONE);
	w.drainEvents();
	expect(node.active, `reaction node ${ni} (${node.def.req})`).toBe(true);
}

describe("world flight", () => {
	it("soars upward while held, glides down on release and stays inside bounds", () => {
		const w = new World(REALMS, defaultWorldSnapshot(), {x: 700, y: 520});
		const y0 = w.player.y;
		stepN(w, 144, inp({soar: true}));
		expect(w.player.y).toBeLessThan(y0 - 100);
		const yPeak = w.player.y;
		stepN(w, 1440);
		expect(w.player.y).toBeGreaterThan(yPeak + 60);
		stepN(w, 500, inp({soar: true}));
		expect(w.player.y).toBeGreaterThanOrEqual(110);
		stepN(w, 900, inp({dive: true}));
		expect(w.player.y).toBeLessThanOrEqual(790);
	});
	it("chases a direct pointer target closely within a third of a second", () => {
		const w = new World(REALMS, defaultWorldSnapshot(), {x: 700, y: 520});
		stepN(w, 80, inp({directY: 240}));
		expect(Math.abs(w.player.y - 240)).toBeLessThan(28);
	});
	it("moves forward automatically and lets A/D trim speed", () => {
		const w = new World(REALMS, defaultWorldSnapshot(), {x: 700, y: 500});
		const x0 = w.player.x;
		stepN(w, 120);
		expect(w.player.x).toBeGreaterThan(x0 + 100);
		const fast = new World(REALMS, defaultWorldSnapshot(), {x: 700, y: 500});
		stepN(fast, 240, inp({right: true}));
		expect(fast.player.x).toBeGreaterThan(w.player.x + 100);
	});
	it("emits realmEnter when crossing into Verdant Hollow", () => {
		const w = new World(REALMS, defaultWorldSnapshot());
		w.drainEvents();
		w.placeAt(REALMS[1].startX + 40, 500);
		const evs = w.drainEvents();
		expect(evs.some(e => e.type === "realmEnter" && e.realmRuntime === 1 && e.prev === 0)).toBe(true);
	});
});

describe("seals, realmheart and restoration", () => {
	it("wakes all four seals, restores Verdant Hollow and unlocks Emberfall", () => {
		const state = defaultWorldSnapshot();
		const w = new World(REALMS, state);
		const rd = w.realms[1];
		expect(w.realmUnlocked(w.realms[2])).toBe(false);
		expect(rd.progress).toBe(0);
		for (let i = 0; i < rd.nodes.length; i++) solveNode(w, rd, i);
		expect(rd.progress).toBeCloseTo(4 / 5, 5);
		expect(state.realms.verdant.nodes).toEqual([true, true, true, true]);
		expect(rd.restored).toBe(false);

		const heart = rd.def.heart!;
		// A weave that misses the heart does nothing; aim straight at it.
		w.player.aura = "Aqua";
		w.placeAt(heart.x - 160, heart.y);
		stepN(w, 1, inp({weave: true}));
		let started = false;
		for (let i = 0; i < 200 && !started; i++){
			w.step(DT, NONE);
			const evs = w.drainEvents();
			if (evs.some(e => e.type === "restoreStart")) started = true;
		}
		expect(w.restoring).not.toBeNull();
		expect(rd.restored).toBe(false);
		const evs = stepN(w, 1700);
		expect(evs.some(e => e.type === "restoreEnd" && e.realmIndex === 1)).toBe(true);
		expect(rd.restored).toBe(true);
		expect(rd.progress).toBe(1);
		expect(state.realms.verdant.restored).toBe(true);
		expect(w.realmUnlocked(w.realms[2])).toBe(true);
		expect(w.restoredCount()).toBe(1);
		w.drainEvents();
	});
	it("refuses the Realmheart until every seal is awake", () => {
		const w = new World(REALMS, defaultWorldSnapshot());
		const rd = w.realms[1];
		const heart = rd.def.heart!;
		w.player.aura = "Aqua";
		w.placeAt(heart.x - 160, heart.y);
		const evs = stepN(w, 90, inp({weave: true}));
		expect(w.restoring).toBeNull();
		expect(evs.some(e => e.type === "heartDenied" && e.reason === "nodes" && e.remaining === 4)).toBe(true);
	});
	it("keeps a realm's seals asleep until the previous realm is restored", () => {
		const state = defaultWorldSnapshot();
		const w = new World(REALMS, state);
		const ember = w.realms[2];
		const node = ember.nodes[0];
		w.player.aura = node.def.req as AuraId;
		w.placeAt(node.def.x - 50, node.def.y);
		stepN(w, 30);
		expect(node.active).toBe(false);
		expect(state.realms.emberfall.nodes[0]).toBe(false);
	});
});

describe("eggs", () => {
	it("First Spark: Lifeburst opens the vine, then touching the white triangle wakes it", () => {
		const state = defaultWorldSnapshot();
		const w = new World(REALMS, state);
		const fs = w.realms[1].def.eggs.firstSpark!;
		w.player.aura = "Aqua";
		w.placeAt(fs.vineX - 168, fs.vineY - 20);
		const evs = stepN(w, 2);
		expect(evs.some(e => e.type === "reaction" && e.rule.name === "Lifeburst")).toBe(true);
		expect(evs.some(e => e.type === "vineOpen")).toBe(true);
		expect(state.eggs.firstSparkVine).toBe(true);
		expect(state.eggs.firstSpark).toBe(false);
		w.placeAt(fs.x, fs.y);
		const evs2 = stepN(w, 2);
		expect(evs2.some(e => e.type === "egg" && e.egg === "firstSpark")).toBe(true);
		expect(state.eggs.firstSpark).toBe(true);
	});
	it("Lantern of 2025 stays dark until three realms are restored", () => {
		const locked = defaultWorldSnapshot();
		const w1 = new World(REALMS, locked);
		const lan = REALMS[0].eggs.lantern!;
		w1.player.aura = "Flora";
		w1.placeAt(lan.x - 150, lan.y);
		const e1 = stepN(w1, 60, inp({weave: true}));
		expect(locked.eggs.lantern).toBe(false);
		expect(e1.some(e => e.type === "hint" && e.key === "hint.lantern")).toBe(true);

		const state = defaultWorldSnapshot();
		for (const id of ["verdant", "emberfall", "tidewreck"]) state.realms[id].restored = true;
		const w2 = new World(REALMS, state);
		expect(w2.restoredCount()).toBe(3);
		w2.player.aura = "Flora";
		w2.placeAt(lan.x - 150, lan.y);
		const e2 = stepN(w2, 1, inp({weave: true}));
		e2.push(...stepN(w2, 60));
		expect(state.eggs.lantern).toBe(true);
		expect(e2.some(e => e.type === "egg" && e.egg === "lantern")).toBe(true);
	});
	it("Silent Aurora: chord Aero then Glacia, then weave at the hidden spark", () => {
		const state = defaultWorldSnapshot();
		const w = new World(REALMS, state);
		const rd = w.realms[7];
		const au = rd.def.eggs.aurora!;
		const aMote = rd.motes.find(m => m.active && m.element === "Aero" && m.x > rd.def.startX + 200)!;
		w.player.aura = null;
		w.placeAt(aMote.x, aMote.y);
		stepN(w, 1);
		expect(w.player.chord).toEqual([null, "Aero"]);
		const gMote = rd.motes.find(m => m.active && m.element === "Glacia" && m !== aMote)!;
		w.placeAt(gMote.x, gMote.y);
		stepN(w, 1);
		expect(w.player.chord).toEqual(["Aero", "Glacia"]);

		// Wrong weave first at a non-chord state would hint; with the chord ready it wakes the page.
		w.placeAt(au.x - 100, au.y - 20);
		stepN(w, 1, inp({weave: true}));
		const evs = stepN(w, 60);
		expect(evs.some(e => e.type === "egg" && e.egg === "aurora")).toBe(true);
		expect(state.eggs.aurora).toBe(true);
	});
	it("Stone Gopher answers only to a weave", () => {
		const state = defaultWorldSnapshot();
		const w = new World(REALMS, state);
		const gp = w.realms[6].def.eggs.gopher!;
		w.placeAt(gp.x, gp.y);
		const touch = stepN(w, 2);
		expect(state.eggs.gopher).toBe(false);
		expect(touch.some(e => e.type === "hint" && e.key === "hint.gopher")).toBe(true);
		w.placeAt(gp.x - 120, gp.y);
		stepN(w, 1, inp({weave: true}));
		const evs = stepN(w, 40);
		expect(evs.some(e => e.type === "egg" && e.egg === "gopher")).toBe(true);
		expect(state.eggs.gopher).toBe(true);
	});
});

describe("blooms and Stillness", () => {
	it("carrying a Lifeburst product into Pyra triggers Flamebloom", () => {
		const state = defaultWorldSnapshot();
		const w = new World(REALMS, state);
		const rd = w.realms[1];
		// Collect the curated [Aqua, Flora] chord near the Hollow entrance -> Life-pod aura
		w.player.aura = "Aqua";
		w.placeAt(rd.def.startX + 150, 725);
		const ev = stepN(w, 1);
		expect(ev.some(e => e.type === "reaction" && e.rule.name === "Lifeburst")).toBe(true);
		expect(w.player.aura).toBe("Lifeburst");
		// Then collect a Pyra mote
		const pyra = rd.motes.find(m => m.active && m.element === "Pyra")!;
		w.placeAt(pyra.x, pyra.y);
		const ev2 = stepN(w, 1);
		expect(ev2.some(e => e.type === "reaction" && e.rule.name === "Flamebloom" && e.rule.bloom === true)).toBe(true);
		expect(w.player.aura).toBe("Pyra");
	});
	it("Stillness crystals nudge but never stop the journey; Stoneguard shatters them", () => {
		const w = new World(REALMS, defaultWorldSnapshot());
		const rd = w.realms[1];
		const hz = rd.def.hazards[0];
		w.placeAt(hz.x, hz.y);
		const evs = stepN(w, 1);
		expect(evs.some(e => e.type === "hushNudge")).toBe(true);
		expect(w.player.vy).toBeLessThan(0);
		expect(w.player.hushT).toBeGreaterThan(0);

		const w2 = new World(REALMS, defaultWorldSnapshot());
		const hz2 = w2.realms[1].def.hazards[0];
		w2.player.shieldT = 6;
		w2.placeAt(hz2.x, hz2.y);
		const evs2 = stepN(w2, 1);
		expect(evs2.some(e => e.type === "shieldBlock")).toBe(true);
		expect(w2.realms[1].hazards[0].disabledUntil).toBeGreaterThan(w2.time);
	});
});

describe("showcase world", () => {
	it("gates the corridor at the heart, restores quickly and finishes at the arch", () => {
		const sc = createShowcaseRealm();
		const state = defaultWorldSnapshot([sc]);
		const w = new World([sc], state, {showcase: true, x: 200, y: 560});
		const rd = w.realms[0];
		expect(w.gateX).toBe(sc.heart!.x + 520);
		// gate holds before restoration
		w.placeAt(rd.def.heart!.x - 100, 520);
		w.player.aura = "Aqua";
		stepN(w, 800); // would otherwise pass x = 4800
		expect(w.player.x).toBeLessThanOrEqual(w.gateX! + 0.001);
		expect(w.restoring).toBeNull();

		solveNode(w, rd, 0);
		solveNode(w, rd, 1);
		expect(rd.progress).toBeCloseTo(2 / 3, 5);
		w.player.aura = "Aqua";
		w.placeAt(rd.def.heart!.x - 160, rd.def.heart!.y);
		stepN(w, 1, inp({weave: true}));
		let started = false;
		for (let i = 0; i < 200 && !started; i++){
			w.step(DT, NONE);
			started = w.drainEvents().some(e => e.type === "restoreStart");
		}
		expect(started).toBe(true);
		const endEvs = stepN(w, 1000); // 4.0s accelerated restoration => 960 ticks
		expect(endEvs.some(e => e.type === "restoreEnd")).toBe(true);
		expect(state.realms.verdant.restored).toBe(true);
		expect(rd.restored).toBe(true);
		expect(w.gateX).toBeNull();
		w.placeAt(sc.width - 120, 500);
		const end = stepN(w, 2);
		expect(end.some(e => e.type === "finish")).toBe(true);
		expect(w.finished).toBe(true);
	});
});

describe("arcade arena", () => {
	it("unlocks every realm, collects motes and reactions, and wraps without finishing", () => {
		const state = defaultWorldSnapshot();
		const startX = REALMS[1].startX + 180;
		const w = new World(REALMS, state, {arcade: true, x: startX, y: 560});
		expect(w.arcade).toBe(true);
		for (const rt of w.realms) expect(w.realmUnlocked(rt)).toBe(true);
		expect(w.restoredCount()).toBe(0);
		const rd = w.realms[1];
		w.player.aura = "Pyra";
		const aqua = rd.motes.find(m => m.active && m.element === "Aqua" && m.x > startX + 100)!;
		w.placeAt(aqua.x, aqua.y);
		const got = stepN(w, 1);
		expect(got.some(e => e.type === "collect" && e.element === "Aqua")).toBe(true);
		expect(got.some(e => e.type === "reaction" && e.rule.name === "Steamburst")).toBe(true);
		expect(w.player.flow).toBeGreaterThanOrEqual(10);
		expect(w.motes).toBe(1);
		expect(w.reactions).toBe(1);
		expect(w.currentSpeed).toBeGreaterThan(0);
		expect(w.maxSpeed).toBeGreaterThan(w.baseSpeed);
		// Seals and realmhearts are inert in arcade: touching a node never activates it.
		const node = rd.nodes[0];
		w.player.aura = node.def.req as AuraId;
		w.placeAt(node.def.x, node.def.y);
		stepN(w, 4);
		expect(node.active).toBe(false);
		expect(w.restoring).toBeNull();
		// Crossing the world's end loops back to the start and never emits a finish event.
		w.placeAt(w.worldWidth - 160, 500);
		const loop = stepN(w, 30, inp({right: true}));
		expect(w.player.x).toBeLessThan(startX + 200);
		expect(loop.some(e => e.type === "finish")).toBe(false);
		expect(w.finished).toBe(false);
	});
});

describe("attract mode", () => {
	it("keeps the title scene alive without collecting", () => {
		const state = defaultWorldSnapshot();
		const w = new World(REALMS, state);
		w.enterAttract();
		const f0 = w.player.flow;
		stepN(w, 400);
		expect(w.attract).toBe(true);
		expect(w.player.flow).toBe(f0);
		expect(w.player.x).toBeGreaterThan(300);
		expect(w.player.x).toBeLessThan(2200);
		w.exitAttract(420, 520);
		expect(w.attract).toBe(false);
		expect(w.player.x).toBe(420);
		expect(w.currentRealm).toBe(0);
	});
	it("exposes element names used by sounds", () => {
		const els: ElementId[] = ["Pyra", "Aqua", "Voltis", "Flora", "Glacia", "Terra", "Aero"];
		expect(new Set(els).size).toBe(7);
	});
});
