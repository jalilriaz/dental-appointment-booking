import test from "node:test";
import assert from "node:assert/strict";
import { can } from "../../auth/permissions";

test("DOCTOR role has clinical permissions and is blocked from admin/billing/staff", () => {
    // Allowed clinical capabilities
    assert.equal(can("DOCTOR", "appointments:read"), true);
    assert.equal(can("DOCTOR", "appointments:notes:read"), true);
    assert.equal(can("DOCTOR", "appointments:notes:write"), true);
    assert.equal(can("DOCTOR", "patients:read"), true);

    // Blocked admin/staff/billing capabilities
    assert.equal(can("DOCTOR", "dashboard:admin"), false);
    assert.equal(can("DOCTOR", "dashboard:staff"), false);
    assert.equal(can("DOCTOR", "revenue:read"), false);
    assert.equal(can("DOCTOR", "settings:read"), false);
    assert.equal(can("DOCTOR", "settings:write"), false);
    assert.equal(can("DOCTOR", "staff:manage"), false);
    assert.equal(can("DOCTOR", "services:manage"), false);
    assert.equal(can("DOCTOR", "appointments:checkout"), false);
});

test("STAFF role retains reception permissions and is blocked from admin-only actions", () => {
    assert.equal(can("STAFF", "dashboard:staff"), true);
    assert.equal(can("STAFF", "appointments:read"), true);
    assert.equal(can("STAFF", "appointments:write"), true);
    assert.equal(can("STAFF", "appointments:checkout"), true);
    assert.equal(can("STAFF", "patients:write"), true);

    assert.equal(can("STAFF", "dashboard:admin"), false);
    assert.equal(can("STAFF", "revenue:read"), false);
    assert.equal(can("STAFF", "staff:manage"), false);
    assert.equal(can("STAFF", "appointments:notes:write"), false);
});

test("PATIENT role has zero internal permissions", () => {
    assert.equal(can("PATIENT", "appointments:read"), false);
    assert.equal(can("PATIENT", "patients:read"), false);
    assert.equal(can("PATIENT", "dashboard:admin"), false);
});
