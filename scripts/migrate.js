require("dotenv").config();

const fs = require("node:fs");
const path = require("node:path");
const {Pool} = require("pg");
const {poolOptions} = require("../server/database/poolOptions");

async function migrate() {
	const connectionString = process.env.DIRECT_URL;
	if (!connectionString) throw new Error("Configure DIRECT_URL para executar as migrações.");

	const pool = new Pool(poolOptions(connectionString));
	try {
		await pool.query(`
			CREATE TABLE IF NOT EXISTS public.fluxopark_schema_migrations (
				name text PRIMARY KEY,
				applied_at timestamptz NOT NULL DEFAULT now()
			);
			ALTER TABLE public.fluxopark_schema_migrations ENABLE ROW LEVEL SECURITY;
			REVOKE ALL ON TABLE public.fluxopark_schema_migrations FROM PUBLIC, anon, authenticated;
			GRANT ALL ON TABLE public.fluxopark_schema_migrations TO service_role;
		`);
		const directory = path.join(__dirname, "..", "server", "database", "migrations");
		const migrations = fs.readdirSync(directory).filter(name => name.endsWith(".sql")).sort();
		for (const name of migrations) {
			const client = await pool.connect();
			try {
				await client.query("BEGIN");
				await client.query("SELECT pg_advisory_xact_lock(hashtext('fluxopark_schema_migrations'))");
				const applied = await client.query(
					"SELECT 1 FROM public.fluxopark_schema_migrations WHERE name = $1",
					[name]
				);
				if (applied.rowCount) {
					await client.query("COMMIT");
					console.log(`Migração já aplicada: ${name}`);
					continue;
				}
				const sql = fs.readFileSync(path.join(directory, name), "utf8");
				await client.query(sql);
				await client.query("INSERT INTO public.fluxopark_schema_migrations (name) VALUES ($1)", [name]);
				await client.query("COMMIT");
				console.log(`Migração aplicada: ${name}`);
			} catch (error) {
				try {
					await client.query("ROLLBACK");
				} catch (rollbackError) {
					console.error("Falha ao reverter a migração:", rollbackError.message);
				}
				throw error;
			} finally {
				client.release();
			}
		}
	} finally {
		await pool.end();
	}
}

if (require.main === module) {
	migrate().catch(error => {
		console.error("Não foi possível aplicar as migrações:", error.message);
		process.exitCode = 1;
	});
}

module.exports = {migrate};
