const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const ts = require("typescript");

// Load the real TypeScript modules with local substitutes for Firebase and request state.
function load(path, mocks) {
  const source = fs.readFileSync(path, "utf8");
  const { outputText } = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true }
  });
  const exports = {};
  new Function("exports", "require", outputText)(exports, name => mocks[name] ?? require(name));
  return exports;
}

test("session verification and origin checks", async () => {
  let token, origin = "https://example.test";
  process.env.APP_ORIGIN = origin;
  const access = load("lib/access.ts", {
    "next/headers": {
      cookies: () => ({ get: () => token && { value: token } }),
      headers: () => new Headers({ origin })
    },
    "firebase-admin/app": { getApps: () => [{}] },
    "firebase-admin/auth": { getAuth: () => ({
      verifySessionCookie(value, checkRevoked) {
        assert.equal(checkRevoked, true);
        if (value === "invalid") throw Error();
        return { role: value };
      }
    }) }
  });
  for (token of [undefined, "invalid", "guest"]) {
    assert.equal((await access.requireRole("staff")).status, 401);
  }
  token = "staff";
  assert.equal((await access.requireRole("admin")).status, 403);
  assert.equal(await access.requireRole("staff", true), undefined);
  token = "admin";
  assert.equal(await access.requireRole("staff"), undefined);
  assert.equal(await access.requireRole("admin", true), undefined);
  origin = "https://elsewhere.test";
  assert.equal((await access.requireRole("admin", true)).status, 403);
});

test("every internal handler checks its required role before processing", () => {
  const staff = ["manual", "excel", "whatsapp"].map(x => "entries/" + x + "/route.ts");
  for (const file of fs.readdirSync("app/api", { recursive: true })) {
    if (!file.endsWith("route.ts") || ["session/route.ts", "entries/enroll/route.ts"].includes(file)) continue;
    const source = fs.readFileSync("app/api/" + file, "utf8");
    const handlers = source.split("export async function ").slice(1);
    assert.ok(handlers.length, file);
    for (const handler of handlers) {
      const role = staff.includes(file) ? "staff" : "admin";
      const write = handler.startsWith("GET(") ? "" : ", true";
      assert.ok(handler.split(") {")[1].trimStart().startsWith(
        `const denied = await requireRole("${role}"${write});\n  if (denied) return denied;`
      ), file);
    }
  }
});

test("display and import fees agree for all grades", () => {
  const schedule = require("../lib/exam-fees.json");
  const fees = load("lib/fees.ts", { "./exam-fees.json": schedule });
  assert.equal(fees.GRADES_WITH_FEES.length, 9);
  for (const { grade, fee } of fees.GRADES_WITH_FEES) {
    assert.ok(fee > 0);
    assert.equal(fees.getFeeForGrade(grade), fee);
    assert.equal(fees.getFeeForGrade(grade === "Initial" ? "IN" : grade.slice(-1)), fee);
  }
  assert.equal(fees.getFeeForGrade("violin"), 0);
});

test("public catalog omits private fields and hidden products", async () => {
  const docs = [true, false].map(visible => ({
    id: String(visible), exists: true,
    data: () => ({ visible, dealer: "private", dealerPrice: 50, internalNotes: "private" })
  }));
  const collection = {
    get: async () => ({ docs }),
    doc: id => ({ get: async () => docs.find(d => d.id === id) })
  };
  const catalog = load("lib/data.ts", {
    "./access": { adminApp: () => ({}) },
    "firebase-admin/firestore": { getFirestore: () => ({ collection: () => collection }) }
  });
  const list = await catalog.getAllProducts();
  assert.equal(list.length, 1);
  assert.equal(await catalog.getProductById("false"), undefined);
  assert.equal(await catalog.getProductById("a/b/c"), undefined);
  assert.deepEqual(await catalog.getProductById("true"), list[0]);
  for (const field of ["dealer", "dealerPrice", "internalNotes"]) {
    assert.ok(!(field in list[0]));
  }
});

test("session creation rejects stale logins and unassigned accounts", async () => {
  let originAllowed = false;
  let claims = { role: "admin", auth_time: 0 };
  const route = load("app/api/session/route.ts", {
    "@/lib/access": {
      sameOrigin: () => originAllowed,
      roleOf: role => role,
      cookieName: "__session",
      identity: () => ({ verifyIdToken: () => claims, createSessionCookie: () => "opaque" })
    }
  });
  const login = () => route.POST({ json: () => ({ token: "example" }) });
  assert.equal((await (await login()).json()).code, "origin");
  originAllowed = true;
  assert.equal((await login()).status, 401);
  claims = { auth_time: Math.floor(Date.now() / 1000) };
  const denied = await login();
  assert.equal(denied.status, 403);
  assert.equal((await denied.json()).code, "missing_role");
  assert.equal(denied.headers.has("set-cookie"), false);
  claims.role = "staff";
  const result = await login();
  assert.equal(result.status, 200);
  assert.match(result.headers.get("set-cookie"), /HttpOnly/);
  assert.match(result.headers.get("set-cookie"), /SameSite=strict/i);
});
