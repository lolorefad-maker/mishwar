// Generates the Java server's assistant.json and seed.json from the Node server, so both answer the same way.
// Run after changing server/src/agent/*, or the demo cars in server/src/seed.js:  node native/shared/server-data.mjs
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const root = new URL('../../', import.meta.url);
const out = new URL('native/server/src/main/resources/', root);
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'mishwar-data-')); // importing the server opens a database: use a throwaway one
process.env.DATA_DIR = dir; process.env.AGENT_MODE = 'offline';
const agent = await import('../../server/src/agent/agent.js');
const { POLICIES } = await import('../../server/src/agent/knowledge.js');
const trips = await import('../../server/src/agent/trips.js');
const { db } = await import('../../server/src/db.js');
const save = (name, data) => fs.writeFileSync(new URL(name, out), `${JSON.stringify(data, null, 1)}\n`);

save('assistant.json', {
  system: agent.SYSTEM, tools: agent.tools, cities: agent.CITY_WORDS, topics: agent.TOPIC_WORDS, policies: POLICIES, typeNames: agent.TYPE_AR,
  places: trips.PLACES, placeWords: trips.PLACE_WORDS, usePer100km: trips.USE, petrolJodPerLitre: trips.PETROL_JOD_L, electricityJodPerKwh: trips.KWH_JOD,
});
const seed = fs.readFileSync(new URL('server/src/seed.js', root), 'utf8');
const list = (name) => { const from = seed.indexOf(`const ${name} = [`) + `const ${name} = `.length; return new Function(`return ${seed.slice(from, seed.indexOf('\n];', from) + 2)}`)(); };
save('seed.json', { cars: list('CARS'), comments: list('comments') });
db.close(); fs.rmSync(dir, { recursive: true, force: true });
