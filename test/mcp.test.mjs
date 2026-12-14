import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { createHash } from "node:crypto";
import { once } from "node:events";
import { readFileSync } from "node:fs";
import { createServer } from "node:http";
import { createInterface } from "node:readline";
import { after, before, test } from "node:test";

const manifest = JSON.parse(readFileSync("lhm.plugin.json", "utf8"));
const requests = [];
const api = createServer(async (req, res) => {
    let body = "";
    for await (const chunk of req) body += chunk;
    requests.push({ path: req.url, body: body && JSON.parse(body) });
    res.setHeader("Content-Type", "application/json");
    if (req.url === "/v2/companies/enrich") {
        res.writeHead(404, { "x-credit-cost": "1", "x-credit-remaining": "4" });
        res.end(JSON.stringify({ detail: "Company could not be found" }));
    } else if (req.url === "/v2/people/42/email") {
        res.writeHead(404);
        res.end(JSON.stringify({ detail: "Person does not have any current company domains" }));
    } else {
        res.end("{}");
    }
});

before(async () => {
    api.listen(0, "127.0.0.1");
    await once(api, "listening");
});
after(() => api.close());

function startServer(t, modern = true) {
    const child = spawn(process.execPath, ["dist/stdio.js"], {
        env: {
            COMPANYENRICH_API_KEY: "fixture",
            COMPANYENRICH_API_URL: `http://127.0.0.1:${api.address().port}`,
        },
        stdio: ["pipe", "pipe", "inherit"],
        timeout: 10_000,
    });
    t.after(() => child.kill());
    const lines = createInterface({ input: child.stdout })[Symbol.asyncIterator]();
    let id = 0;
    return async (method, params = {}) => {
        const _meta = {
            "io.modelcontextprotocol/protocolVersion": "2026-07-28",
            "io.modelcontextprotocol/clientCapabilities": {},
        };
        if (modern) params = { ...params, _meta };
        const message = { jsonrpc: "2.0", id: ++id, method, params };
        child.stdin.write(JSON.stringify(message) + "\n");
        const line = await lines.next();
        assert.ok(!line.done, `Server exited during ${method}`);
        const reply = JSON.parse(line.value);
        assert.equal(reply.id, id);
        assert.equal(reply.error, undefined, JSON.stringify(reply.error));
        if (method === "initialize") {
            child.stdin.write('{"jsonrpc":"2.0","method":"notifications/initialized"}\n');
        }
        return reply.result;
    };
}

test("legacy clients can initialize and see the marketplace tools", async (t) => {
    const request = startServer(t, false);
    const hello = await request("initialize", {
        protocolVersion: "2025-11-25",
        clientInfo: { name: "test", version: "1" },
        capabilities: {},
    });
    assert.equal(hello.serverInfo.version, manifest.version);
    const { tools } = await request("tools/list");
    assert.deepEqual(
        tools.map(({ name, description, inputSchema }) => ({ name, description, inputSchema })),
        manifest.tools,
    );
});

test("clients can discover, inspect and verify all skills without API calls", async (t) => {
    const request = startServer(t);
    const previous = requests.length;
    const { capabilities } = await request("server/discover");
    assert.ok(capabilities.resources);
    assert.ok(capabilities.extensions["io.modelcontextprotocol/skills"]);
    const { skills } = await request("skills/list");
    assert.deepEqual(skills.map(s => s.frontmatter.name).sort(), [
        "company-research",
        "find-prospects",
        "find-similar-companies",
        "growth-signals",
        "lead-research",
    ]);
    for (const skill of skills) {
        const { uri, frontmatter: { name } } = skill;
        assert.equal(uri, `skill://${name}/SKILL.md`);
        assert.deepEqual((await request("skills/get", { uri })).skill, skill);
        const { contents } = await request("resources/read", { uri });
        const source = readFileSync(`skills/${name}/SKILL.md`);
        assert.equal(contents[0].text, source.toString());
        assert.deepEqual(skill.resources, [{
            uri,
            size: source.length,
            digest: "sha256:" + createHash("sha256").update(source).digest("hex"),
        }]);
    }
    assert.equal(requests.length, previous);
});

test("skill examples pass tool validation and reach the mock API intact", async (t) => {
    const request = startServer(t);
    for (const [skill, name] of [
        ["company-research", "enrich_company"],
        ["find-prospects", "count_people"],
        ["find-similar-companies", "count_companies"],
        ["growth-signals", "count_companies"],
    ]) {
        const source = readFileSync(`skills/${skill}/SKILL.md`, "utf8");
        const example = source.match(/```json\n([\s\S]+?)\n```/);
        assert.ok(example, `Missing JSON example in ${skill}`);
        const args = JSON.parse(example[1]);
        const result = await request("tools/call", { name, arguments: args });
        assert.ok(!result.isError, `${skill}: ${JSON.stringify(result.content)}`);
        const { path, body } = requests.at(-1);
        if (name === "enrich_company") {
            const url = new URL(path, "http://localhost");
            assert.equal(url.pathname, "/v2/companies/enrich");
            assert.equal(url.searchParams.get("domain"), args.domain);
            assert.deepEqual(url.searchParams.getAll("expand"), args.expand);
        } else {
            assert.equal(path, name === "count_people" ? "/v2/people/search/count" : "/v2/companies/search/count");
            assert.deepEqual(body, args);
        }
    }
});

test("people counts and searches keep person and employer location filters separate", async (t) => {
    const request = startServer(t);
    const query = {
        filter: { state: { in: [12] }, city: { notIn: [34] } },
        company: { filter: { city: { in: [56] } } },
    };
    for (const name of ["count_people", "search_people"]) {
        const result = await request("tools/call", { name, arguments: query });
        assert.ok(!result.isError);
        const count = name === "count_people";
        assert.deepEqual(requests.at(-1), {
            path: count ? "/v2/people/search/count" : "/v2/people/search",
            body: count ? query : { ...query, pageSize: 20 },
        });
    }
});

test("incomplete or inverted workforce filters fail before any paid search", async (t) => {
    const request = startServer(t);
    const previous = requests.length;
    const growth = { period: "m6", department: "sales" };
    for (const filter of [
        { workforceGrowth: growth },
        { workforceGrowth: { period: "m6", min: 0 } },
        { workforceGrowth: { department: "sales", max: 0 } },
        { workforceGrowth: { ...growth, min: 1, max: 0 } },
        { workforceSize: [{}] },
        { workforceSize: [{ min: 2, max: 1 }] },
    ]) {
        const result = await request("tools/call", { name: "search_companies", arguments: { filter } });
        assert.equal(result.isError, true, JSON.stringify(filter));
    }
    assert.equal(requests.length, previous);
    const filter = { workforceGrowth: { ...growth, min: 0 }, workforceSize: [{ max: 0 }] };
    await request("tools/call", { name: "search_companies", arguments: { filter } });
    assert.deepEqual(requests.at(-1).body.filter, filter);
});

test("charged misses expose credits and email lookup preserves the 404 reason", async (t) => {
    const request = startServer(t);
    const miss = await request("tools/call", {
        name: "enrich_company_by_properties", arguments: { name: "Example" },
    });
    assert.equal(miss.isError, true);
    assert.deepEqual(miss.structuredContent.creditInfo, { cost: 1, remaining: 4 });
    assert.deepEqual(JSON.parse(miss.content[0].text), miss.structuredContent);
    const email = await request("tools/call", { name: "enrich_person_email", arguments: { id: 42 } });
    assert.equal(email.isError, true);
    assert.match(email.content[0].text, /does not have any current company domains/);
});
