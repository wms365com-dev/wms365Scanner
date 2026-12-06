const assert = require("node:assert/strict");
const { readFileSync } = require("node:fs");
const path = require("node:path");
const test = require("node:test");
const vm = require("node:vm");

const source = readFileSync(path.join(__dirname, "server.js"), "utf8");

function loadAssignmentFunctions() {
    const range = (start, end) => source.slice(source.indexOf(`async function ${start}(`), source.indexOf(`async function ${end}(`));
    return vm.runInNewContext(
        range("getAppUserCompanyAssignments", "getAppUsersWithAssignments")
         + range("getAccessibleCompanyNamesForAppUser", "assertAppUserCompanyAccess")
         + "({ attachAppUserCompanyAssignments, getAccessibleCompanyNamesForAppUser })",
        { normalizeText: value => String(value || "").trim().toUpperCase(), isSuperAdminUser: user => user.role === "super_admin" }
    );
}

function transactionClient({ failFirst = false } = {}) {
    let busy = false;
    const calls = [];
    return {
        calls,
        async query(sql, params) {
            assert.equal(busy, false, "a transaction client cannot have overlapping queries");
            assert.deepEqual([...params], [7]);
            busy = true;
            calls.push(sql);
            try {
                await Promise.resolve();
                if (failFirst) throw new Error("company lookup failed");
                if (sql.includes("select distinct cfl.account_name")) {
                    return { rows: [{ account_name: "TEST COMPANY" }, { account_name: "TEST WAREHOUSE COMPANY" }] };
                }
                if (sql.includes("fl.code")) return { rows: [{ id: 3, code: "TEST-WH", is_active: true }] };
                return { rows: [{ account_name: "TEST COMPANY" }] };
            } finally {
                busy = false;
            }
        }
    };
}

test("warehouse login reads direct company, warehouse, and inherited company assignments without overlapping queries", async () => {
    const { attachAppUserCompanyAssignments } = loadAssignmentFunctions();
    const client = transactionClient();
    const user = await attachAppUserCompanyAssignments(client, { id: 7, role: "warehouse_admin" });
    assert.deepEqual([...user.assigned_companies], ["TEST COMPANY"]);
    assert.deepEqual(user.assigned_fulfillment_locations.map(location => location.id).join(","), "3");
    assert.deepEqual([...user.inherited_companies], ["TEST COMPANY", "TEST WAREHOUSE COMPANY"]);
    assert.equal(client.calls.length, 3);
});

test("company access keeps its deduplicated scope without overlapping queries or doing a super-admin lookup", async () => {
    const { getAccessibleCompanyNamesForAppUser } = loadAssignmentFunctions();
    const client = transactionClient();
    const companies = await getAccessibleCompanyNamesForAppUser(client, { app_user_id: 7, role: "warehouse_worker" });
    assert.deepEqual([...companies], ["TEST COMPANY", "TEST WAREHOUSE COMPANY"]);
    assert.deepEqual([...(await getAccessibleCompanyNamesForAppUser(client, { id: 7, role: "super_admin" }))], []);
    assert.equal(client.calls.length, 2);
});

test("a failed company assignment lookup does not issue later queries or return partial warehouse access", async () => {
    const { attachAppUserCompanyAssignments, getAccessibleCompanyNamesForAppUser } = loadAssignmentFunctions();
    const client = transactionClient({ failFirst: true });
    await assert.rejects(attachAppUserCompanyAssignments(client, { id: 7 }), /company lookup failed/);
    await assert.rejects(getAccessibleCompanyNamesForAppUser(client, { id: 7 }), /company lookup failed/);
    assert.equal(await attachAppUserCompanyAssignments(client, null), null);
    assert.equal(client.calls.length, 2);
});
