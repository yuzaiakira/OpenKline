import { mount } from "svelte";
import App from "./App.svelte";

const target = document.querySelector<HTMLElement>("#app");
if (target === null) throw new Error("Svelte host is missing");
const app = mount(App, { target });
export default app;
