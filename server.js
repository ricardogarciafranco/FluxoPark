require("dotenv").config();

const path = require("node:path");
const {Pool} = require("pg");
const {createApp} = require("./server/app");
const {poolOptions} = require("./server/database/poolOptions");
const {PostgresRepository} = require("./server/database/postgresRepository");

async function start() {
	const isProduction = process.env.NODE_ENV === "production" || process.env.RENDER === "true";
	const databaseUrl = process.env.DATABASE_URL;
	if (isProduction && !databaseUrl) {
		throw new Error("DATABASE_URL é obrigatória em produção; a API local não será iniciada.");
	}

	let pool = null;
	let repository = null;
	if (databaseUrl) {
		pool = new Pool(poolOptions(databaseUrl));
		try {
			await pool.query("SELECT 1 FROM public.fluxopark_records LIMIT 0");
		} catch (error) {
			await pool.end();
			throw new Error(`O banco não está pronto. Execute npm run db:setup antes de iniciar a API. ${error.message}`);
		}
		repository = new PostgresRepository(pool);
	}

	const app = createApp({
		repository,
		demoApiEnabled: !isProduction || process.env.DEMO_API_ENABLED === "true",
		administratorRegistrationCode: process.env.ADMIN_REGISTRATION_CODE ||
			(isProduction ? "" : "administrador123"),
		staticDirectory: process.argv.includes("--static") ? path.resolve(__dirname, "dist") : undefined
	});
	const port = Number(process.env.PORT) || 3000;
	let httpServer;
	try {
		httpServer = await new Promise((resolve, reject) => {
			const listener = app.listen(port, () => resolve(listener));
			listener.once("error", reject);
		});
	} catch (error) {
		await pool?.end();
		throw error;
	}
	console.log(`FluxoPark API disponível na porta ${port}${repository ? " (PostgreSQL)" : " (JSON local)"}.`);

	const shutdown = () => {
		httpServer.close(error => {
			if (error) console.error("Falha ao encerrar o servidor:", error.message);
			pool?.end().catch(poolError => console.error("Falha ao encerrar o pool:", poolError.message));
		});
	};
	process.once("SIGINT", shutdown);
	process.once("SIGTERM", shutdown);
	return {app, httpServer, pool};
}

if (require.main === module) {
	start().catch(error => {
		console.error("Não foi possível iniciar a API:", error.message);
		process.exitCode = 1;
	});
}

module.exports = {start};
