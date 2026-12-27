export type ElementId = "Pyra" | "Aqua" | "Voltis" | "Flora" | "Glacia" | "Terra" | "Aero";
export type ProductAura = "Lifeburst" | "Growthspark";
export type AuraId = ElementId | ProductAura;
export type ReactionType = "amplifying" | "transformative" | "catalyze" | "status" | "bloom";

export interface ElementDef{
	id: ElementId;
	color: number;
	hex: string;
}

// Order matters: Flow Trials pick elements with next() % 7 against this exact order.
export const ELEMENTS: readonly ElementDef[] = [
	{id: "Pyra", color: 0xde0000, hex: "#DE0000"},
	{id: "Aqua", color: 0x1c94e9, hex: "#1C94E9"},
	{id: "Voltis", color: 0x800089, hex: "#800089"},
	{id: "Flora", color: 0x009c17, hex: "#009C17"},
	{id: "Glacia", color: 0x59cfda, hex: "#59CFDA"},
	{id: "Terra", color: 0xffaa44, hex: "#FFAA44"},
	{id: "Aero", color: 0x75c2aa, hex: "#75C2AA"}
];
export const ELEMENT_IDS: readonly ElementId[] = ELEMENTS.map(e => e.id);

export const ELEMENT_BY_ID: Record<ElementId, ElementDef> = {
	Pyra: ELEMENTS[0],
	Aqua: ELEMENTS[1],
	Voltis: ELEMENTS[2],
	Flora: ELEMENTS[3],
	Glacia: ELEMENTS[4],
	Terra: ELEMENTS[5],
	Aero: ELEMENTS[6]
};

export const PRODUCT_COLORS: Record<ProductAura, number> = {
	Lifeburst: 0x86f07a,
	Growthspark: 0xe2f45a
};
export const PRODUCT_HEX: Record<ProductAura, string> = {
	Lifeburst: "#86F07A",
	Growthspark: "#E2F45A"
};

export function isElement(aura: AuraId): aura is ElementId{
	return (ELEMENT_IDS as readonly string[]).includes(aura);
}
export function auraColor(aura: AuraId): number{
	return isElement(aura) ? ELEMENT_BY_ID[aura].color : PRODUCT_COLORS[aura];
}
export function auraHex(aura: AuraId): string{
	return isElement(aura) ? ELEMENT_BY_ID[aura].hex : PRODUCT_HEX[aura];
}

export interface ReactionRule{
	name: string;
	a: AuraId;
	b: AuraId;
	type: ReactionType;
	multiplier?: number;
	bonus: number;
	product?: ProductAura;
	bloom?: boolean;
	trialBonus?: number;
}

// Unordered pairs are listed in both directions because order decides the outcome.
const RULES: ReactionRule[] = [
	{name: "Steamburst", a: "Pyra", b: "Aqua", type: "amplifying", multiplier: 2, bonus: 0, trialBonus: 30},
	{name: "Steamburst", a: "Aqua", b: "Pyra", type: "amplifying", multiplier: 1.5, bonus: 0, trialBonus: 30},
	{name: "Frostburn", a: "Pyra", b: "Glacia", type: "amplifying", multiplier: 2, bonus: 0, trialBonus: 30},
	{name: "Frostburn", a: "Glacia", b: "Pyra", type: "amplifying", multiplier: 1.5, bonus: 0, trialBonus: 30},
	{name: "Sparkflare", a: "Voltis", b: "Pyra", type: "transformative", bonus: 175, trialBonus: 40},
	{name: "Sparkflare", a: "Pyra", b: "Voltis", type: "transformative", bonus: 175, trialBonus: 40},
	{name: "Chillshock", a: "Voltis", b: "Glacia", type: "transformative", bonus: 60, trialBonus: 25},
	{name: "Chillshock", a: "Glacia", b: "Voltis", type: "transformative", bonus: 60, trialBonus: 25},
	{name: "Voltflow", a: "Voltis", b: "Aqua", type: "transformative", bonus: 90, trialBonus: 25},
	{name: "Voltflow", a: "Aqua", b: "Voltis", type: "transformative", bonus: 90, trialBonus: 25},
	{name: "Galeweave", a: "Aero", b: "Pyra", type: "transformative", bonus: 60, trialBonus: 20},
	{name: "Galeweave", a: "Aero", b: "Aqua", type: "transformative", bonus: 60, trialBonus: 20},
	{name: "Galeweave", a: "Aero", b: "Voltis", type: "transformative", bonus: 60, trialBonus: 20},
	{name: "Galeweave", a: "Aero", b: "Glacia", type: "transformative", bonus: 60, trialBonus: 20},
	{name: "Stoneguard", a: "Terra", b: "Pyra", type: "transformative", bonus: 40, trialBonus: 20},
	{name: "Stoneguard", a: "Terra", b: "Aqua", type: "transformative", bonus: 40, trialBonus: 20},
	{name: "Stoneguard", a: "Terra", b: "Voltis", type: "transformative", bonus: 40, trialBonus: 20},
	{name: "Stoneguard", a: "Terra", b: "Glacia", type: "transformative", bonus: 40, trialBonus: 20},
	{name: "Wildfire", a: "Pyra", b: "Flora", type: "transformative", bonus: 60, trialBonus: 25},
	{name: "Wildfire", a: "Flora", b: "Pyra", type: "transformative", bonus: 60, trialBonus: 25},
	{name: "Icebind", a: "Aqua", b: "Glacia", type: "status", bonus: 40, trialBonus: 20},
	{name: "Icebind", a: "Glacia", b: "Aqua", type: "status", bonus: 40, trialBonus: 20},
	{name: "Lifeburst", a: "Aqua", b: "Flora", type: "transformative", bonus: 70, product: "Lifeburst", trialBonus: 25},
	{name: "Lifeburst", a: "Flora", b: "Aqua", type: "transformative", bonus: 70, product: "Lifeburst", trialBonus: 25},
	{name: "Growthspark", a: "Flora", b: "Voltis", type: "catalyze", bonus: 60, product: "Growthspark", trialBonus: 30},
	{name: "Growthspark", a: "Voltis", b: "Flora", type: "catalyze", bonus: 60, product: "Growthspark", trialBonus: 30},
	// Second-order blooms: carry a product aura into the right element.
	{name: "Shockbloom", a: "Growthspark", b: "Voltis", type: "bloom", bonus: 200, bloom: true},
	{name: "Shockbloom", a: "Voltis", b: "Growthspark", type: "bloom", bonus: 200, bloom: true},
	{name: "Wildgrowth", a: "Growthspark", b: "Flora", type: "bloom", bonus: 200, bloom: true},
	{name: "Wildgrowth", a: "Flora", b: "Growthspark", type: "bloom", bonus: 200, bloom: true},
	{name: "Flamebloom", a: "Lifeburst", b: "Pyra", type: "bloom", bonus: 150, bloom: true},
	{name: "Flamebloom", a: "Pyra", b: "Lifeburst", type: "bloom", bonus: 150, bloom: true},
	{name: "Surgebloom", a: "Lifeburst", b: "Voltis", type: "bloom", bonus: 150, bloom: true},
	{name: "Surgebloom", a: "Voltis", b: "Lifeburst", type: "bloom", bonus: 150, bloom: true}
];

const RULE_BY_KEY = new Map<string, ReactionRule>();
for (const r of RULES){
	RULE_BY_KEY.set(`${r.a}>${r.b}`, r);
}

/** Ordered lookup: `a` is the carried aura, `b` the newly collected element. Includes blooms. */
export function reactionRule(a: AuraId, b: AuraId): ReactionRule | undefined{
	return RULE_BY_KEY.get(`${a}>${b}`);
}
export function firstOrderRule(a: AuraId, b: AuraId): ReactionRule | undefined{
	const r = RULE_BY_KEY.get(`${a}>${b}`);
	return r && !r.bloom ? r : undefined;
}
export function bloomRule(a: AuraId, b: AuraId): ReactionRule | undefined{
	const r = RULE_BY_KEY.get(`${a}>${b}`);
	return r && r.bloom ? r : undefined;
}

export interface ReactionInfo{
	name: string;
	type: ReactionType;
	rules: ReactionRule[];
	rule: ReactionRule; // canonical first rule, used for hints and audio
	pairs: string[];
	bonusText: string;
	flow: number;
}

export const REACTION_ORDER: readonly string[] = [
	"Steamburst", "Frostburn", "Sparkflare", "Chillshock", "Voltflow", "Galeweave", "Stoneguard",
	"Wildfire", "Icebind", "Lifeburst", "Growthspark",
	"Shockbloom", "Wildgrowth", "Flamebloom", "Surgebloom"
];

const INFO_MAP = new Map<string, ReactionInfo>();
for (const r of RULES){
	let info = INFO_MAP.get(r.name);
	if (!info){
		info = {name: r.name, type: r.type, rules: [], rule: r, pairs: [], bonusText: "", flow: 0};
		INFO_MAP.set(r.name, info);
	}
	info.rules.push(r);
}
for (const info of INFO_MAP.values()){
	info.pairs = info.rules.map(r => r.multiplier ? `${r.a} → ${r.b} ×${r.multiplier}` : `${r.a} → ${r.b}`);
	const amplify = info.rules.filter(r => r.multiplier !== undefined);
	if (amplify.length > 0){
		const seen: number[] = [];
		for (const r of amplify){
			if (!seen.includes(r.multiplier!)) seen.push(r.multiplier!);
		}
		info.bonusText = seen.map(m => `×${m}`).join(" / ");
		info.flow = Math.round(seen[0] * 25);
	} else {
		const r = info.rule;
		info.bonusText = `+${r.bonus}`;
		info.flow = r.bonus;
	}
}
export function reactionInfo(name: string): ReactionInfo{
	const info = INFO_MAP.get(name);
	if (!info) throw new Error(`Unknown reaction: ${name}`);
	return info;
}
export const REACTIONS: ReactionInfo[] = REACTION_ORDER.map(n => reactionInfo(n));
export const FIRST_ORDER_REACTIONS: ReactionInfo[] = REACTIONS.filter(r => r.type !== "bloom");
export const BLOOM_REACTIONS: ReactionInfo[] = REACTIONS.filter(r => r.type === "bloom");

/** Flat Flow Trial bonuses (only first-order reactions can happen in the corridor). */
export const TRIAL_BONUS: Record<string, number> = {
	Steamburst: 30, Frostburn: 30, Sparkflare: 40, Wildfire: 25, Lifeburst: 25,
	Icebind: 20, Voltflow: 25, Chillshock: 25, Growthspark: 30, Galeweave: 20, Stoneguard: 20
};

/** A recommended chord (carried element then catalyst) that triggers a reaction. */
export function chordForReaction(name: string): [ElementId, ElementId]{
	const info = reactionInfo(name);
	const rule = info.rules.find(r => isElement(r.a) && isElement(r.b as AuraId) && !r.bloom);
	if (!rule) throw new Error(`No elemental chord for ${name}`);
	return [rule.a as ElementId, rule.b as ElementId];
}
