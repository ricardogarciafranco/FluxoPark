require("dotenv").config();

const {Pool} = require("pg");
const {poolOptions} = require("../server/database/poolOptions");
const {loadSeedRecords} = require("./seed-data");

async function seed() {
	const connectionString = process.env.DIRECT_URL;
	if (!connectionString) throw new Error("Configure DIRECT_URL para carregar os dados de demonstração.");

	const records = loadSeedRecords();
	const pool = new Pool(poolOptions(connectionString));
	let client;
	const insertedByCollection = new Map();
	let skipped = 0;
	try {
		client = await pool.connect();
		await client.query("BEGIN");
		for (const {collection, id, data} of records) {
			const result = await client.query(
				`INSERT INTO public.fluxopark_records (collection, id, data)
				 VALUES ($1, $2, $3::jsonb)
				 ON CONFLICT (collection, id) DO NOTHING`,
				[collection, id, JSON.stringify(data)]
			);
			if (result.rowCount) insertedByCollection.set(collection, (insertedByCollection.get(collection) || 0) + 1);
			else skipped += 1;
		}
		await client.query("COMMIT");
		console.log(`Carga concluída: ${[...insertedByCollection].map(([name, count]) => `${name}=${count}`).join(", ") || "nenhum registro novo"}.`);
		if (skipped) console.log(`${skipped} registro(s) já existentes foram preservados.`);
	} catch (error) {
		try {
			await client.query("ROLLBACK");
		} catch (rollbackError) {
			console.error("Falha ao reverter a carga:", rollbackError.message);
		}
		throw error;
	} finally {
		client?.release();
		await pool.end();
	}
}

if (require.main === module) {
	seed().catch(error => {
		console.error("Não foi possível carregar os dados de demonstração:", error.message);
		process.exitCode = 1;
	});
}

module.exports = {seed};
