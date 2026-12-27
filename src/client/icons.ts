export type IconId = "Pyra" | "Aqua" | "Voltis" | "Flora" | "Glacia" | "Terra" | "Aero" | "Lifeburst" | "Growthspark" | "star" | "triangle" | "heart" | "globe" | "sparkle";

/** Small inline SVG icons for DOM UI; they use currentColor so CSS can tint them. */
export function iconSvg(id: string, size = 18): string{
	const open = `<svg class="icon icon-${id}" width="${size}" height="${size}" viewBox="0 0 64 64" aria-hidden="true" focusable="false">`;
	let body = "";
	switch (id){
		case "Pyra":
			body = `<path fill="currentColor" d="M32 4c10 11 18 19 16 32-2 12-10 22-16 22s-16-8-18-22c-1-9 3-15 8-21 1 6 4 8 6 10 0-7 2-14 4-21z"/><path fill="var(--icon-cut, rgba(0,0,0,.35))" d="M32 30c5 6 8 11 6 18-1 5-4 8-6 8s-6-4-7-9c-1-6 2-11 7-17z"/>`;
			break;
		case "Aqua":
			body = `<path fill="currentColor" d="M32 4c7 12 18 21 18 34 0 12-8 22-18 22S14 50 14 38C14 25 25 16 32 4z"/><ellipse cx="25" cy="40" rx="4.5" ry="7" fill="var(--icon-cut, rgba(0,0,0,.3))" transform="rotate(-20 25 40)"/>`;
			break;
		case "Voltis":
			body = `<path fill="currentColor" d="M38 3 14 35h12l-4 26 28-36H36z"/>`;
			break;
		case "Flora":
			body = `<g transform="rotate(-45 32 32)"><path fill="currentColor" d="M32 4c15 10 19 28 0 56C13 32 17 14 32 4z"/><path d="M32 16v34M32 30l8-7M32 38l-8-7" fill="none" stroke="var(--icon-cut, rgba(0,0,0,.35))" stroke-width="3.4" stroke-linecap="round"/></g>`;
			break;
		case "Glacia":
			body = `<g fill="none" stroke="currentColor" stroke-width="4.4" stroke-linecap="round"><path d="M32 6v52M9.5 19l45 26M54.5 19l-45 26"/><path d="m32 18-7-6m7 6 7-6m-7 34-7-6m7 6 7-6M17 27l-2-9m2 9-9 2m41-2 2-9m-2 9 9 2M17 41l-2 9m2-9-9-2m41 2 2 9m-2-9 9-2"/></g><circle cx="32" cy="32" r="4.5" fill="currentColor"/>`;
			break;
		case "Terra":
			body = `<path fill="currentColor" d="M32 4 52 18l-5 40H17l-5-40z"/><path d="M32 12v40M14 22l18 11 18-11" fill="none" stroke="var(--icon-cut, rgba(0,0,0,.35))" stroke-width="3.6" stroke-linecap="round" stroke-linejoin="round"/>`;
			break;
		case "Aero":
			body = `<g fill="none" stroke="currentColor" stroke-width="5.4" stroke-linecap="round"><path d="M11 35a21 21 0 1 1 35 15"/><path d="M20 28a11 11 0 1 1 19 9"/></g><circle cx="31" cy="33" r="4" fill="currentColor"/>`;
			break;
		case "Lifeburst":
			body = `<ellipse cx="32" cy="42" rx="15" ry="18" fill="currentColor"/><ellipse cx="32" cy="42" rx="6" ry="9" fill="var(--icon-cut, rgba(0,0,0,.32))"/><path fill="currentColor" d="M31 25C14 22 12 9 12 7c9 0 20 6 20 18zM33 25c17-3 19-16 19-18-9 0-20 6-20 18z"/>`;
			break;
		case "Growthspark":
			body = `<path fill="currentColor" d="M26 56C8 42 12 22 28 8c14 14 14 34-2 48z" transform="rotate(-12 26 36)"/><path fill="currentColor" d="m48 6 3 10 10 3-10 3-3 10-3-10-10-3 10-3z"/><path d="M25 48 27 22" stroke="var(--icon-cut, rgba(0,0,0,.3))" stroke-width="3" stroke-linecap="round"/>`;
			break;
		case "star":
			body = `<path fill="currentColor" d="M32 3c3 16 7 22 29 29-22 7-26 13-29 29-3-16-7-22-29-29 22-7 26-13 29-29z"/>`;
			break;
		case "triangle":
			body = `<path d="M32 10 56 52H8z" fill="none" stroke="currentColor" stroke-width="6" stroke-linejoin="round"/>`;
			break;
		case "heart":
			body = `<path fill="currentColor" d="M32 58C10 42 6 26 16 16c12-10 24 2 16 10 8-8 20-20 32-10 10 10 6 26-16 42-5 4-11 0-16 0z" transform="translate(0 2)"/>`;
			break;
		case "globe":
			body = `<g fill="none" stroke="currentColor" stroke-width="4"><circle cx="32" cy="32" r="24"/><ellipse cx="32" cy="32" rx="10" ry="24"/><path d="M8 32h48M13 19h38M13 45h38"/></g>`;
			break;
		case "sparkle":
		default:
			body = `<path fill="currentColor" d="M32 6c2 12 6 18 10 20-4 2-8 8-10 20-2-12-6-18-10-20 4-2 8-8 10-20zM48 36c1 6 3 9 5 10-2 1-4 4-5 10-1-6-3-9-5-10 2-1 4-4 5-10zM16 10c1 5 2 7 4 8-2 1-3 3-4 8-1-5-2-7-4-8 2-1 3-3 4-8z"/>`;
			break;
	}
	return `${open}${body}</svg>`;
}

export function starIcon(size = 16): string{
	return `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="m12 2.5 2.9 6.2 6.6.8-4.9 4.6 1.3 6.6L12 17.5l-5.9 3.2 1.3-6.6L2.5 9.5l6.6-.8z"/></svg>`;
}
