import type {KeyBindings, SoarMode} from "../core/save";

export interface InputSample{
	soar: boolean;
	dive: boolean;
	left: boolean;
	right: boolean;
	weave: boolean;
	/** World-space Y the collector should chase while pointer/touch steering is active. */
	directY: number | null;
}

export type BindAction = keyof KeyBindings;

const KONAMI = ["ArrowUp", "ArrowUp", "ArrowDown", "ArrowDown", "ArrowLeft", "ArrowRight", "ArrowLeft", "ArrowRight", "KeyB", "KeyA"];

export class InputManager{
	enabled = false;
	soarMode: SoarMode = "hold";
	keys: KeyBindings = {soar: "Space", weave: "KeyE", dive: "KeyS"};
	onKonami?: () => void;
	onPauseKey?: () => void;

	/** Story/showcase: fly the collector directly with mouse drag or touch drag (old swipe feel, smoother). */
	directSteer = false;
	private readonly down = new Set<string>();
	private mouseLeft = false;
	private pointerEl: HTMLElement | null = null;
	private pointerY: number | null = null;
	private steerTouches = new Map<number, {x: number; y: number; t: number; moved: boolean; right: boolean}>();
	private rightTouches = new Map<number, {x: number; y: number; t: number; diving: boolean}>();
	private leftTouches = new Set<number>();
	private btnDive = false;
	private weaveQueued = false;
	private soarTapQueued = false;
	private toggleOn = false;
	private prevSoarRaw = false;
	private konamiPos = 0;
	private gpWeavePrev = false;
	private gpPausePrev = false;
	private capture: {action: BindAction; cb: (code: string | null) => void} | null = null;

	constructor(){
		window.addEventListener("keydown", e => this.onKeyDown(e), true);
		window.addEventListener("keyup", e => this.onKeyUp(e));
		window.addEventListener("blur", () => this.clearAll());
		document.addEventListener("visibilitychange", () => {
			if (document.hidden) this.clearAll();
		});
	}

	attachPointer(el: HTMLElement): void{
		this.pointerEl = el;
		el.addEventListener("contextmenu", e => e.preventDefault());
		el.addEventListener("pointerdown", e => this.onPointerDown(e));
		el.addEventListener("pointermove", e => this.onPointerMove(e));
		const end = (e: PointerEvent): void => this.onPointerUp(e, false);
		const cancel = (e: PointerEvent): void => this.onPointerUp(e, true);
		el.addEventListener("pointerup", end);
		el.addEventListener("pointercancel", cancel);
		el.addEventListener("lostpointercapture", cancel);
	}

	get capturing(): boolean{
		return this.capture !== null;
	}

	beginCapture(action: BindAction, cb: (code: string | null) => void): void{
		this.capture = {action, cb};
	}

	/** Used by the on-screen touch buttons. */
	tapWeave(): void{
		this.weaveQueued = true;
	}
	setDiveButton(down: boolean): void{
		this.btnDive = down;
	}

	clearAll(): void{
		this.down.clear();
		this.mouseLeft = false;
		this.pointerY = null;
		this.steerTouches.clear();
		this.rightTouches.clear();
		this.leftTouches.clear();
		this.btnDive = false;
		this.soarTapQueued = false;
		this.toggleOn = false;
		this.prevSoarRaw = false;
	}

	/** Maps a pointer position over the canvas to the world's playable Y band (110..790). */
	private pointerToWorldY(e: PointerEvent): number | null{
		if (!this.pointerEl) return null;
		const rect = this.pointerEl.getBoundingClientRect();
		if (rect.height <= 0) return null;
		const frac = Math.max(0, Math.min(1, (e.clientY - rect.top) / rect.height));
		return 110 + frac * 680;
	}

	private isTypingTarget(t: EventTarget | null): boolean{
		if (!(t instanceof HTMLElement)) return false;
		const tag = t.tagName;
		return tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || t.isContentEditable;
	}

	private onKeyDown(e: KeyboardEvent): void{
		if (this.capture){
			e.preventDefault();
			e.stopImmediatePropagation();
			const {cb} = this.capture;
			if (e.code === "Escape"){
				this.capture = null;
				cb(null);
				return;
			}
			this.capture = null;
			cb(e.code);
			return;
		}
		if (this.isTypingTarget(e.target)) return;
		if (!e.repeat){
			// Konami code (keyboard Old Ways)
			if (e.code === KONAMI[this.konamiPos]){
				this.konamiPos++;
				if (this.konamiPos >= KONAMI.length){
					this.konamiPos = 0;
					this.onKonami?.();
				}
			} else {
				this.konamiPos = e.code === KONAMI[0] ? 1 : 0;
			}
		}
		this.down.add(e.code);
		if (this.enabled){
			if (!e.repeat && (e.code === this.keys.soar || e.code === "KeyW" || e.code === "ArrowUp")) this.soarTapQueued = true;
			if (!e.repeat && (e.code === this.keys.weave || e.code === "KeyR")) this.weaveQueued = true;
			if (["Space", "ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"].includes(e.code)) e.preventDefault();
		}
	}

	private onKeyUp(e: KeyboardEvent): void{
		this.down.delete(e.code);
	}

	private onPointerDown(e: PointerEvent): void{
		if (this.capture) return;
		if (e.pointerType === "mouse"){
			if (e.button === 0){
				this.mouseLeft = true;
				this.pointerY = this.pointerToWorldY(e);
				if (this.directSteer){
					try{ (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId); }catch{ /* optional */ }
				}
			} else if (e.button === 2) this.weaveQueued = true;
			return;
		}
		const rect = (e.currentTarget as HTMLElement).getBoundingClientRect();
		const frac = (e.clientX - rect.left) / Math.max(1, rect.width);
		if (this.directSteer){
			this.pointerY = this.pointerToWorldY(e);
			this.steerTouches.set(e.pointerId, {x: e.clientX, y: e.clientY, t: performance.now(), moved: false, right: frac >= 0.6});
			return;
		}
		if (frac < 0.6){
			this.leftTouches.add(e.pointerId);
		} else {
			this.rightTouches.set(e.pointerId, {x: e.clientX, y: e.clientY, t: performance.now(), diving: false});
		}
	}

	private onPointerMove(e: PointerEvent): void{
		if (e.pointerType === "mouse"){
			if (this.mouseLeft) this.pointerY = this.pointerToWorldY(e);
			return;
		}
		const st = this.steerTouches.get(e.pointerId);
		if (st){
			if (!st.moved && Math.hypot(e.clientX - st.x, e.clientY - st.y) > 8) st.moved = true;
			this.pointerY = this.pointerToWorldY(e);
			return;
		}
		const r = this.rightTouches.get(e.pointerId);
		if (!r) return;
		if (!r.diving && e.clientY - r.y > 26) r.diving = true;
	}

	private onPointerUp(e: PointerEvent, cancelled: boolean): void{
		if (e.pointerType === "mouse"){
			if (e.button === 0){
				this.mouseLeft = false;
				this.pointerY = null;
			}
			return;
		}
		const st = this.steerTouches.get(e.pointerId);
		if (st){
			this.steerTouches.delete(e.pointerId);
			if (!cancelled && st.right && !st.moved && performance.now() - st.t < 450) this.weaveQueued = true;
			if (this.steerTouches.size === 0) this.pointerY = null;
			return;
		}
		this.leftTouches.delete(e.pointerId);
		const r = this.rightTouches.get(e.pointerId);
		if (r){
			this.rightTouches.delete(e.pointerId);
			if (!cancelled && !r.diving && performance.now() - r.t < 450) this.weaveQueued = true;
		}
	}

	private pollGamepad(): {soar: boolean; dive: boolean; left: boolean; right: boolean; weave: boolean; pause: boolean}{
		const out = {soar: false, dive: false, left: false, right: false, weave: false, pause: false};
		try{
			const pads = navigator.getGamepads ? navigator.getGamepads() : [];
			for (const gp of pads){
				if (!gp || !gp.connected) continue;
				const b = (i: number): boolean => !!gp.buttons[i] && (gp.buttons[i].pressed || gp.buttons[i].value > 0.4);
				const gSoar = b(0) || (gp.buttons[7]?.value ?? 0) > 0.3;
				const gDive = b(1) || (gp.buttons[6]?.value ?? 0) > 0.3;
				const gWeave = b(2) || b(5);
				const gPause = b(9);
				const ax = gp.axes[0] ?? 0;
				const left = b(14) || ax < -0.45;
				const right = b(15) || ax > 0.45;
				if (gWeave && !this.gpWeavePrev) out.weave = true;
				if (gPause && !this.gpPausePrev) out.pause = true;
				this.gpWeavePrev = gWeave;
				this.gpPausePrev = gPause;
				out.soar = out.soar || gSoar;
				out.dive = out.dive || gDive;
				out.left = out.left || left;
				out.right = out.right || right;
				break;
			}
		} catch {
			// Gamepad access can throw in blocked contexts; ignore.
		}
		return out;
	}

	/** Reads the current input state; `weave` is true only on the tick of the press (edge). */
	sample(): InputSample{
		const gp = this.pollGamepad();
		if (gp.pause && this.enabled) this.onPauseKey?.();
		const keySoar = this.down.has(this.keys.soar) || this.down.has("KeyW") || this.down.has("ArrowUp");
		const keyDive = this.down.has(this.keys.dive) || this.down.has("ArrowDown");
		let divingTouch = this.btnDive;
		for (const r of this.rightTouches.values()) if (r.diving) divingTouch = true;
		const steering = this.enabled && this.directSteer;
		let directY: number | null = null;
		if (steering && this.pointerY !== null && (this.mouseLeft || this.steerTouches.size > 0)){
			directY = this.pointerY;
		}
		const soarRaw = this.enabled && (steering
			? (keySoar || gp.soar)
			: (keySoar || this.mouseLeft || this.leftTouches.size > 0 || gp.soar));
		const diveRaw = this.enabled && (keyDive || divingTouch || gp.dive);
		const leftRaw = this.enabled && (this.down.has("KeyA") || this.down.has("ArrowLeft") || gp.left);
		const rightRaw = this.enabled && (this.down.has("KeyD") || this.down.has("ArrowRight") || gp.right);
		let soar: boolean;
		if (this.soarMode === "toggle"){
			// Use a queued keydown edge so a tap shorter than one frame still flips toggle mode.
			const pressed = this.soarTapQueued || (soarRaw && !this.prevSoarRaw);
			if (pressed) this.toggleOn = !this.toggleOn;
			soar = this.enabled && this.toggleOn;
		} else {
			soar = soarRaw;
			this.toggleOn = false;
		}
		this.soarTapQueued = false;
		this.prevSoarRaw = soarRaw;
		const weave = this.enabled && (this.weaveQueued || gp.weave);
		this.weaveQueued = false;
		return {soar, dive: diveRaw, left: leftRaw, right: rightRaw, weave, directY};
	}
}
