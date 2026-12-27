import {defineConfig} from "vite";
import {readFileSync} from "fs";

let packageJson=JSON.parse(readFileSync(new URL("package.json", import.meta.url),"utf-8"));
let version=packageJson.version;

export default defineConfig({
	root: "src",
	// Relative asset URLs keep the built game working from a subfolder and from a local copy.
	base: "./",
	publicDir: "../public",
	build: {
		outDir: "../dist",
		emptyOutDir: true,
		assetsDir: "assets",
		minify: "oxc",
		target: "es6",
		cssMinify: true,
		chunkSizeWarningLimit: 2000,
		rolldownOptions: {
			// Both pages are built, otherwise the rules page is silently missing from dist.
			input: {
				index: "index.html",
				rules: "rules.html"
			},
			treeshake: true,
			output: {
				codeSplitting: true,
				manualChunks(id){
					let normalized=id.replace(/\\/g, "/");
					// pnpm puts packages behind .pnpm/<name>@<version>/node_modules/<name>, so the
					// real package name follows the last node_modules segment.
					let marker=normalized.lastIndexOf("/node_modules/");
					if (marker===-1){
						return;
					}
					let parts=normalized.slice(marker+"/node_modules/".length).split("/");
					if (parts[0].startsWith("@")){
						let scoped=`${parts[0]}/${parts[1]}`;
						return `vendor-${scoped.replace("@","").replace("/","-")}`;
					}
					if (parts[0]==="tone"){
						return "vendor-tone";
					}
					return "vendor-other";
				}
			}
		}
	},
	plugins: [
		{
			name: "inject-version",
			transformIndexHtml(html){
				return html.replace(/__APP_VERSION__/g, version);
			}
		}
	],
	server: {
		host: "::",
		port: 6008,
		open: false
	},
	preview: {
		host: "::",
		port: 6008,
		open: false
	}
});
