const fs = require("node:fs");
const path = require("node:path");
const {COLLECTIONS} = require("../server/database/collections");

function readJson(filePath) {
	return JSON.parse(fs.readFileSync(filePath, "utf8"));
}

function loadSeedRecords(projectRoot = path.resolve(__dirname, "..")) {
	const sources = [
		readJson(path.join(projectRoot, "db.json")),
		...fs.readdirSync(path.join(projectRoot, "mocks"))
			.filter(fileName => fileName.endsWith(".json"))
			.sort()
			.map(fileName => readJson(path.join(projectRoot, "mocks", fileName)))
	];
	const records = new Map();

	for (const source of sources) {
		for (const [collection, values] of Object.entries(source)) {
			if (!COLLECTIONS.includes(collection) || !Array.isArray(values)) {
				throw new Error(`Coleção de seed inválida: ${collection}.`);
			}
			for (const value of values) {
				if (!value || !["string", "number"].includes(typeof value.id) || !String(value.id).trim()) {
					throw new Error(`Registro sem id válido na coleção ${collection}.`);
				}
				records.set(`${collection}\u0000${value.id}`, {collection, id: String(value.id), data: value});
			}
		}
	}

	return [...records.values()];
}

module.exports = {loadSeedRecords};
