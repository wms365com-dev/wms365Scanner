"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const source = fs.readFileSync(path.join(__dirname, ".railway", "railway.ts"), "utf8");

test("WMS plans preserve the existing sandbox wrapper and production validation command", () => {
    const safeCommand = "env -u NPM_CONFIG_PRODUCTION -u npm_config_production npm run check:deploy";
    const sandbox = source.split('service("wms365-sandbox", {')[1]?.split(/\n\s*\}\);/)[0];
    const production = source.split('service("wms365Scanner", {')[1]?.split(/\n\s*\}\);/)[0];
    assert.ok(sandbox?.includes(`buildCommand: "${safeCommand}"`));
    assert.match(production, /buildCommand:\s*"npm run check:deploy"/);
});

test("warning suppression changes only the build validation environment", () => {
    assert.match(source, /start:\s*"node server\.js"/);
    assert.match(source, /healthcheck:\s*"\/api\/health"/);
    assert.doesNotMatch(source, /variables:\s*\{[^}]*NPM_CONFIG_PRODUCTION/s);
});
