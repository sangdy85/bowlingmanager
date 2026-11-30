// Run: node --test tests/mobile-me.test.cjs
// Synthetic in-memory fixtures only. No database or production calls.
const assert = require('node:assert/strict');
const { test } = require('node:test');
const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');
const { createRequire } = require('node:module');

function loadTs(relative, overrides = {}, cache = new Map()) {
    const filename = path.resolve(__dirname, '..', relative);
    if (cache.has(filename)) return cache.get(filename).exports;
    const module = { exports: {} };
    cache.set(filename, module);
    const nativeRequire = createRequire(filename);
    const localRequire = id => {
        if (Object.hasOwn(overrides, id)) return overrides[id];
        if (id.startsWith('@/')) return loadTs(`src/${id.slice(2)}.ts`, overrides, cache);
        return nativeRequire(id);
    };
    const compiled = ts.transpileModule(fs.readFileSync(filename, 'utf8'), {
        compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020, esModuleInterop: true },
    }).outputText;
    new Function('require', 'module', 'exports', compiled)(localRequire, module, module.exports);
    return module.exports;
}

function loadRoute({ userId = 'user-1', user, databaseError } = {}) {
    let query;
    const route = loadTs('src/app/api/mobile/v1/me/route.ts', {
        '@/lib/mobile-api/auth': { getMobileApiUserId: async () => userId },
        '@/lib/prisma': {
            user: {
                findUnique: async args => {
                    query = args;
                    if (databaseError) throw databaseError;
                    return user;
                },
            },
        },
    });
    return { route, query: () => query };
}

const request = new Request('https://example.test/api/mobile/v1/me');

test('/me requires authentication before querying the user table', async () => {
    const fixture = loadRoute({ userId: null });
    const response = await fixture.route.GET(request);
    assert.equal(response.status, 401);
    assert.equal(fixture.query(), undefined);
});

test('/me selects and returns only the public mobile profile contract', async () => {
    const user = {
        id: 'user-1',
        email: 'fixture@example.test',
        name: 'Fixture User',
        role: 'USER',
        handicap: null,
    };
    const fixture = loadRoute({ user });
    const response = await fixture.route.GET(request);
    const body = await response.json();

    assert.equal(response.status, 200);
    assert.deepEqual(fixture.query(), {
        where: { id: 'user-1' },
        select: { id: true, email: true, name: true, role: true, handicap: true },
    });
    assert.deepEqual(body, { success: true, data: user });
    assert.deepEqual(Object.keys(body.data).sort(), ['email', 'handicap', 'id', 'name', 'role']);
    assert.equal(JSON.stringify(body).includes('password'), false);
    assert.equal(JSON.stringify(body).includes('token'), false);
});

test('/me treats a deleted user as unauthorized', async () => {
    const response = await loadRoute({ user: null }).route.GET(request);
    assert.equal(response.status, 401);
});

test('/me hides internal database errors', async () => {
    const originalError = console.error;
    console.error = () => {};
    try {
        const response = await loadRoute({ databaseError: new Error('private database detail') }).route.GET(request);
        const body = await response.json();
        assert.equal(response.status, 500);
        assert.equal(JSON.stringify(body).includes('private database detail'), false);
        assert.equal(JSON.stringify(body).includes('stack'), false);
    } finally {
        console.error = originalError;
    }
});

function loadDeleteRoute({ userId = 'user-1', ownedTeams = [], deletedCount = 1 } = {}) {
    const calls = { deleteMany: [] };
    const route = loadTs('src/app/api/mobile/v1/me/route.ts', {
        '@/lib/mobile-api/auth': { getMobileApiUserId: async () => userId },
        '@/lib/prisma': {
            team: { findMany: async args => { calls.teamQuery = args; return ownedTeams; } },
            user: {
                findUnique: async () => null,
                deleteMany: async args => { calls.deleteMany.push(args); return { count: deletedCount }; },
            },
        },
    });
    return { route, calls };
}

const deleteRequest = new Request('https://example.test/api/mobile/v1/me', { method: 'DELETE' });

test('DELETE /me requires authentication and deletes nothing without it', async () => {
    const fixture = loadDeleteRoute({ userId: null });
    const response = await fixture.route.DELETE(deleteRequest);
    assert.equal(response.status, 401);
    assert.deepEqual(fixture.calls.deleteMany, []);
});

test('DELETE /me deletes only the authenticated user', async () => {
    const fixture = loadDeleteRoute();
    const response = await fixture.route.DELETE(deleteRequest);
    assert.equal(response.status, 200);
    assert.deepEqual(await response.json(), { success: true, data: { deleted: true } });
    assert.deepEqual(fixture.calls.deleteMany, [{ where: { id: 'user-1' } }]);
    assert.deepEqual(fixture.calls.teamQuery.where, { ownerId: 'user-1', isActive: true });
});

test('DELETE /me refuses while the user still owns an active team', async () => {
    const fixture = loadDeleteRoute({ ownedTeams: [{ name: '스트라이크' }] });
    const response = await fixture.route.DELETE(deleteRequest);
    assert.equal(response.status, 409);
    const body = await response.json();
    assert.equal(body.error.code, 'OWNS_TEAMS');
    assert.match(body.error.message, /스트라이크/);
    assert.deepEqual(fixture.calls.deleteMany, []);
});
