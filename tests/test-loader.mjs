import { register } from "node:module";
import { pathToFileURL } from "node:url";

const hooks = `
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const root = ${JSON.stringify(process.cwd())};

function resolveTs(basePath) {
  for (const ext of ["", ".ts", ".tsx"]) {
    const candidate = basePath + ext;
    if (fs.existsSync(candidate) && fs.statSync(candidate).isFile()) {
      return pathToFileURL(candidate).href;
    }
  }
  return null;
}

export async function resolve(specifier, context, nextResolve) {
  if (specifier === "server-only") {
    return { shortCircuit: true, url: "data:text/javascript,export default {};" };
  }
  if (specifier === "next/headers") {
    return nextResolve("next/headers.js", context);
  }
  if (specifier.startsWith("@/")) {
    const url = resolveTs(path.join(root, "src", specifier.slice(2)));
    if (url) return { shortCircuit: true, url };
  }
  if ((specifier.startsWith("./") || specifier.startsWith("../")) && context.parentURL?.startsWith("file:")) {
    const parentDir = path.dirname(fileURLToPath(context.parentURL));
    const url = resolveTs(path.resolve(parentDir, specifier));
    if (url) return { shortCircuit: true, url };
  }
  return nextResolve(specifier, context);
}
`;

register(`data:text/javascript;base64,${Buffer.from(hooks).toString("base64")}`, pathToFileURL(import.meta.url));
