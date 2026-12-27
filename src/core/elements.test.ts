import {describe, expect, it} from "vitest";
import {
	TRIAL_BONUS, ELEMENTS, ELEMENT_IDS, REACTIONS, FIRST_ORDER_REACTIONS, BLOOM_REACTIONS,
	reactionRule, firstOrderRule, bloomRule, chordForReaction, reactionInfo
} from "./elements";
import {REALMS, WORLD_WIDTH, createShowcaseRealm, realmUnlocked} from "./realms";

describe("elements", () => {
	it("keeps the canonical element order and colours", () => {
		expect(ELEMENT_IDS).toEqual(["Pyra", "Aqua", "Voltis", "Flora", "Glacia", "Terra", "Aero"]);
		expect(ELEMENTS.map(e => e.hex)).toEqual(["#DE0000", "#1C94E9", "#800089", "#009C17", "#59CFDA", "#FFAA44", "#75C2AA"]);
	});
});

describe("ordered reactions", () => {
	it("Steamburst multiplier depends on order", () => {
		expect(firstOrderRule("Pyra", "Aqua")?.multiplier).toBe(2);
		expect(firstOrderRule("Aqua", "Pyra")?.multiplier).toBe(1.5);
		expect(firstOrderRule("Pyra", "Aqua")?.name).toBe("Steamburst");
		expect(firstOrderRule("Aqua", "Pyra")?.name).toBe("Steamburst");
	});
	it("Frostburn, Sparkflare, Chillshock, Voltflow, Wildfire, Icebind, Lifeburst, Growthspark", () => {
		expect(firstOrderRule("Pyra", "Glacia")).toMatchObject({name: "Frostburn", multiplier: 2});
		expect(firstOrderRule("Glacia", "Pyra")).toMatchObject({name: "Frostburn", multiplier: 1.5});
		expect(firstOrderRule("Voltis", "Pyra")).toMatchObject({name: "Sparkflare", bonus: 175});
		expect(firstOrderRule("Pyra", "Voltis")).toMatchObject({name: "Sparkflare", bonus: 175});
		expect(firstOrderRule("Voltis", "Glacia")).toMatchObject({name: "Chillshock", bonus: 60});
		expect(firstOrderRule("Voltis", "Aqua")).toMatchObject({name: "Voltflow", bonus: 90});
		expect(firstOrderRule("Pyra", "Flora")).toMatchObject({name: "Wildfire", bonus: 60});
		expect(firstOrderRule("Flora", "Pyra")).toMatchObject({name: "Wildfire", bonus: 60});
		expect(firstOrderRule("Aqua", "Glacia")).toMatchObject({name: "Icebind", bonus: 40});
		expect(firstOrderRule("Glacia", "Aqua")).toMatchObject({name: "Icebind", bonus: 40});
		expect(firstOrderRule("Aqua", "Flora")).toMatchObject({name: "Lifeburst", bonus: 70, product: "Lifeburst"});
		expect(firstOrderRule("Flora", "Voltis")).toMatchObject({name: "Growthspark", bonus: 60, product: "Growthspark"});
	});
	it("Aero and Terra only react in the listed direction", () => {
		for (const el of ["Pyra", "Aqua", "Voltis", "Glacia"] as const){
			expect(firstOrderRule("Aero", el)?.name).toBe("Galeweave");
			expect(firstOrderRule("Terra", el)?.name).toBe("Stoneguard");
			expect(firstOrderRule(el, "Aero")).toBeUndefined();
			expect(firstOrderRule(el, "Terra")).toBeUndefined();
		}
		expect(firstOrderRule("Aero", "Flora")).toBeUndefined();
		expect(firstOrderRule("Aero", "Terra")).toBeUndefined();
		expect(firstOrderRule("Aqua", "Aqua")).toBeUndefined();
	});
	it("second-order blooms trigger from product auras", () => {
		expect(bloomRule("Growthspark", "Voltis")?.name).toBe("Shockbloom");
		expect(bloomRule("Growthspark", "Flora")?.name).toBe("Wildgrowth");
		expect(bloomRule("Lifeburst", "Pyra")?.name).toBe("Flamebloom");
		expect(bloomRule("Lifeburst", "Voltis")?.name).toBe("Surgebloom");
		expect(reactionRule("Growthspark", "Voltis")?.bloom).toBe(true);
		expect(firstOrderRule("Growthspark", "Voltis")).toBeUndefined();
		expect(reactionRule("Lifeburst", "Aqua")).toBeUndefined();
		expect(reactionRule("Growthspark", "Aqua")).toBeUndefined();
	});
	it("lists 15 songbook reactions: 11 first-order + 4 blooms", () => {
		expect(REACTIONS.length).toBe(15);
		expect(FIRST_ORDER_REACTIONS.length).toBe(11);
		expect(BLOOM_REACTIONS.length).toBe(4);
		expect(REACTIONS.map(r => r.name)).toContain("Surgebloom");
	});
	it("trial bonus table matches the shared spec", () => {
		expect(TRIAL_BONUS).toEqual({
			Steamburst: 30, Frostburn: 30, Sparkflare: 40, Wildfire: 25, Lifeburst: 25,
			Icebind: 20, Voltflow: 25, Chillshock: 25, Growthspark: 30, Galeweave: 20, Stoneguard: 20
		});
		expect(Object.keys(TRIAL_BONUS).sort()).toEqual(FIRST_ORDER_REACTIONS.map(r => r.name).sort());
	});
	it("every reaction has a solvable elemental chord", () => {
		for (const info of FIRST_ORDER_REACTIONS){
			const [a, b] = chordForReaction(info.name);
			expect(firstOrderRule(a, b)?.name).toBe(info.name);
		}
		expect(reactionInfo("Steamburst").bonusText).toBe("×2 / ×1.5");
	});
});

describe("story realm data", () => {
	it("has hub + 7 realms laid out continuously", () => {
		expect(REALMS.map(r => r.id)).toEqual(["hub", "verdant", "emberfall", "tidewreck", "stormpeak", "frostvault", "stonewake", "skyreach"]);
		let x = 0;
		for (const r of REALMS){
			expect(r.startX).toBe(x);
			expect(r.endX).toBe(r.startX + r.width);
			expect(r.width).toBeGreaterThanOrEqual(2600);
			x = r.endX;
		}
		expect(WORLD_WIDTH).toBe(x);
	});
	it("gives every song realm four seals and a Realmheart", () => {
		for (const r of REALMS){
			if (r.hub){
				expect(r.nodes.length).toBe(0);
				expect(r.heart).toBeNull();
				continue;
			}
			expect(r.nodes.length).toBeGreaterThanOrEqual(3);
			expect(r.nodes.length).toBeLessThanOrEqual(5);
			expect(r.heart).not.toBeNull();
			for (const n of r.nodes){
				expect(n.x).toBeGreaterThan(r.startX + 400);
				expect(n.x).toBeLessThan(r.endX - 400);
				if (n.kind === "aura"){
					expect(ELEMENT_IDS).toContain(n.req);
				} else {
					expect(FIRST_ORDER_REACTIONS.map(x => x.name)).toContain(n.req);
				}
			}
		}
	});
	it("makes every seal solvable from nearby motes", () => {
		for (const r of REALMS){
			for (const n of r.nodes){
				const near = r.motes.filter(m => Math.abs(m.x - n.x) < 620);
				if (n.kind === "aura"){
					expect(near.some(m => m.element === n.req)).toBe(true);
				} else {
					const [a, b] = chordForReaction(n.req);
					expect(near.some(m => m.element === a)).toBe(true);
					expect(near.some(m => m.element === b)).toBe(true);
					// The catalyst orb sits within activation reach of the seal.
					const bs = near.filter(m => m.element === b);
					expect(bs.some(m => Math.abs(m.x - n.x) <= 470)).toBe(true);
				}
			}
		}
	});
	it("places the four story eggs in the right realms", () => {
		const byId = Object.fromEntries(REALMS.map(r => [r.id, r]));
		expect(byId.verdant.eggs.firstSpark?.x).toBeLessThan(byId.verdant.startX + 700);
		expect(byId.hub.eggs.lantern).toBeTruthy();
		expect(byId.stonewake.eggs.gopher).toBeTruthy();
		expect(byId.skyreach.eggs.aurora).toBeTruthy();
		expect(byId.skyreach.eggs.aurora!.y).toBeLessThan(260);
	});
	it("unlocks realms in order", () => {
		const restored = REALMS.map(() => false);
		expect(realmUnlocked(0, restored)).toBe(true);
		expect(realmUnlocked(1, restored)).toBe(true);
		expect(realmUnlocked(2, restored)).toBe(false);
		restored[1] = true;
		expect(realmUnlocked(2, restored)).toBe(true);
		expect(realmUnlocked(3, restored)).toBe(false);
	});
	it("builds a showcase corridor with two seals, heart and a gate", () => {
		const sc = createShowcaseRealm();
		expect(sc.width).toBe(13200);
		expect(sc.nodes.length).toBe(2);
		expect(sc.heart?.x).toBeLessThan(5000);
		expect(sc.motes.some(m => m.element === "Aqua" && m.x < 800)).toBe(true);
		expect(sc.motes.some(m => m.element === "Flora" && m.x > 2400 && m.x < 3000)).toBe(true);
		expect(sc.landmarks.some(l => l.kind === "finish-arch")).toBe(true);
	});
});
