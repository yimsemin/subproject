import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { promoteVerified } from "./publish.mjs";

const [adapter, directory, wrangler] = process.argv.slice(2);
if (!adapter || !directory || !wrangler) throw Error("Adapter, package directory and Wrangler are required");
const { publish } = await import(pathToFileURL(resolve(adapter)).href);
await publish(resolve(directory), resolve(wrangler), promoteVerified);
