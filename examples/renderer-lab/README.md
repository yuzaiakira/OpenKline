# Renderer Lab

This internal demonstration compares Canvas2D with the WebGL2 hybrid renderer using a deterministic dataset. It includes all supported series types, 1k/10k/100k bar choices, indicators, drawings, theme selection, automatic selection, and actual `WEBGL_lose_context` loss/restoration.

Start the local example server with:

```sh
npm run dev
```

Open `http://127.0.0.1:4173/examples/renderer-lab/index.html`. Choose **Canvas2D + WebGL2 comparison** to view equivalent chart states side by side. The diagnostics panel reports the backend that actually rendered and any fallback reason. The demo uses internal renderer selection only; normal `createChart` calls remain Canvas2D by default.

The host browser may provide WebGL2 through a software renderer. This page does not claim that WebGL2 is hardware accelerated based on API availability alone.

If another local project already uses port 4173, set `OPENKLINE_TEST_PORT=4174 npm run dev`; the server prints the active URL. Browser tests and evidence scripts use the same environment variable and retain port 4173 by default.
