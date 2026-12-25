import assert from "node:assert/strict";
import { after, afterEach, before, test } from "node:test";
import { needsPostgres, testDatabase } from "./database.ts";

const KEY = "ab".repeat(32), OTHER = "cd".repeat(32);
let database: Awaited<ReturnType<typeof testDatabase>>;
let zyvo: typeof import("@zyvo/db");
before(async () => {
  delete process.env.ZYVO_SECRET_KEY;
  database = await testDatabase();
  zyvo = await import("@zyvo/db");
});
after(() => database?.drop());
afterEach(() => { process.env.ZYVO_SECRET_KEY = KEY; });

const github = { id: 1, slug: "app", name: "App", htmlUrl: "https://github.com/apps/app", clientId: "client",
  clientSecret: "github-client-secret", privateKey: "github-private-key", webhookSecret: "github-webhook-secret" };

test("secrets are encrypted in place and stay readable to Zyvo", { skip: needsPostgres }, async () => {
  const { db } = database!;
  const one = async (sql: string, values: unknown[] = []) => (await db.query(sql, values)).rows[0];
  // An installation from before encryption: everything is plain text.
  const project = await one(`INSERT INTO projects (name,slug,deployment_mode,env_vars,compose_secret)
    VALUES ('app','app','serverless',$1,'stack-secret') RETURNING id`, [{ TOKEN: "env-secret", EMPTY: "" }]);
  await one("INSERT INTO deployments (project_id,runtime_config) VALUES ($1,$2)", [project.id, { port: 3000, env: { TOKEN: "running-secret" } }]);
  await one("INSERT INTO deployments (project_id,runtime_config) VALUES ($1,$2)", [project.id, { services: ["web"], public: "web" }]);
  await one(`INSERT INTO servers (name,host,port,username,fingerprint,domain,public_key,private_key)
    VALUES ('s','h',22,'u','f','example.test','public','ssh-secret')`);
  const row = await one(`INSERT INTO databases (name,engine,version,container_name,volume_name,db_name,username,password)
    VALUES ('data','postgres','17','c','v','data','zyvo','database-secret') RETURNING id`);
  await one("INSERT INTO database_links (database_id,project_id,env_var) VALUES ($1,$2,'DATABASE_URL')", [row.id, project.id]);
  await one(`INSERT INTO backup_destinations (name,kind,endpoint,bucket,access_key_id,secret_access_key)
    VALUES ('s3','s3','https://s3.test','b','id','s3-secret')`);
  await zyvo.saveGithubApp(github);
  await zyvo.saveSecretSetting("tunnel", { token: "tunnel-secret" });
  const dump = async () => JSON.stringify(await Promise.all(["projects", "deployments", "servers", "databases", "backup_destinations", "settings"]
    .map(async table => (await db.query(`SELECT * FROM ${table}`)).rows)));
  const secrets = ["env-secret", "stack-secret", "running-secret", "ssh-secret", "database-secret", "s3-secret", "tunnel-secret",
    github.clientSecret, github.privateKey, github.webhookSecret];

  assert.equal(await zyvo.encryptSecrets(), 0, "Nothing happens without a key");
  process.env.ZYVO_SECRET_KEY = KEY;
  assert.equal(await zyvo.seal("early"), "early", "The worker has not switched encryption on yet");
  const plain = await dump();
  for (const secret of secrets) assert(plain.includes(secret));

  assert.equal(await zyvo.encryptSecrets(), 8);
  const stored = await dump();
  for (const secret of secrets) assert(!stored.includes(secret), secret + " is still readable");
  assert(stored.includes('"TOKEN"') && stored.includes("github.com/apps/app"), "Names and public details stay readable");
  assert.equal(await zyvo.encryptSecrets(), 0, "A second run changes nothing");
  assert.equal(await dump(), stored);

  const { env_vars, compose_secret } = await one("SELECT env_vars, compose_secret FROM projects WHERE id=$1", [project.id]);
  assert.deepEqual(await zyvo.projectEnv(project.id, env_vars),
    { TOKEN: "env-secret", EMPTY: "", DATABASE_URL: "postgresql://zyvo:database-secret@c:5432/data" });
  assert.equal(zyvo.unseal(compose_secret), "stack-secret");
  assert.equal(zyvo.unseal((await one("SELECT private_key FROM servers")).private_key), "ssh-secret");
  assert.deepEqual(await zyvo.readSecretSetting("tunnel"), { token: "tunnel-secret" });
  assert.deepEqual(await zyvo.readSecretSetting("github_app"), github);
  assert.deepEqual((await one("SELECT runtime_config FROM deployments WHERE runtime_config ? 'services'")).runtime_config, { services: ["web"], public: "web" });

  // New values are encrypted from now on, each differently.
  const [a, b] = [await zyvo.seal("same"), await zyvo.seal("same")];
  assert.match(a, /^enc:v1:/);
  assert.notEqual(a, b);
  assert.equal(zyvo.unseal(a), "same");
  assert.deepEqual(zyvo.unsealValues(await zyvo.sealValues({ A: "ü\n$x", B: "" })), { A: "ü\n$x", B: "" });
});

test("Zyvo refuses to run without the key its secrets were encrypted with", { skip: needsPostgres }, async () => {
  process.env.ZYVO_SECRET_KEY = KEY;
  const sealed = await zyvo.seal("value");
  await zyvo.checkSecretKey();
  delete process.env.ZYVO_SECRET_KEY;
  await assert.rejects(zyvo.checkSecretKey(), /ZYVO_SECRET_KEY is not set/);
  assert.throws(() => zyvo.unseal(sealed), /ZYVO_SECRET_KEY is not set/);
  process.env.ZYVO_SECRET_KEY = OTHER;
  await assert.rejects(zyvo.checkSecretKey(), /not the key/);
  assert.throws(() => zyvo.unseal(sealed), /could not be decrypted/);
  process.env.ZYVO_SECRET_KEY = "short";
  await assert.rejects(zyvo.checkSecretKey(), /64 hexadecimal/);
  process.env.ZYVO_SECRET_KEY = KEY;
  const tampered = sealed.slice(0, -6) + (sealed.at(-6) === "A" ? "B" : "A") + sealed.slice(-5);
  assert.throws(() => zyvo.unseal(tampered), /could not be decrypted/);
  for (const text of ["", "plain", "enc:v1:", "enc:v1:not sealed"]) assert.equal(zyvo.unseal(text), text);
});
