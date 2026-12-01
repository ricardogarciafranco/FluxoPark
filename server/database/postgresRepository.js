const {randomUUID} = require("node:crypto");
const {COLLECTIONS} = require("./collections");

class PostgresRepository {
	constructor(pool) {
		this.pool = pool;
	}

	assertCollection(collection) {
		if (!COLLECTIONS.includes(collection)) {
			const error = new Error("Coleção não encontrada.");
			error.statusCode = 404;
			throw error;
		}
	}

	async list(collection) {
		this.assertCollection(collection);
		const result = await this.pool.query(
			"SELECT data FROM public.fluxopark_records WHERE collection = $1 ORDER BY created_at, id",
			[collection]
		);
		return result.rows.map(row => row.data);
	}

	async get(collection, id) {
		this.assertCollection(collection);
		const result = await this.pool.query(
			"SELECT data FROM public.fluxopark_records WHERE collection = $1 AND id = $2",
			[collection, id]
		);
		return result.rows[0]?.data ?? null;
	}

	async findAccountByEmail(collection, email) {
		this.assertCollection(collection);
		const result = await this.pool.query(
			`SELECT data FROM public.fluxopark_records
			 WHERE collection = $1 AND lower(data->>'email') = lower($2)
			 LIMIT 1`,
			[collection, email]
		);
		return result.rows[0]?.data ?? null;
	}

	async create(collection, record) {
		this.assertCollection(collection);
		const id = record.id === undefined || record.id === null || record.id === "" ? randomUUID() : String(record.id);
		const data = {...record, id: record.id === undefined || record.id === null || record.id === "" ? id : record.id};
		const result = await this.pool.query(
			`INSERT INTO public.fluxopark_records (collection, id, data)
			 VALUES ($1, $2, $3::jsonb)
			 RETURNING data`,
			[collection, id, JSON.stringify(data)]
		);
		return result.rows[0].data;
	}

	async update(collection, id, record, replace = false) {
		this.assertCollection(collection);
		const data = {...record};
		delete data.id;
		const result = await this.pool.query(
			`UPDATE public.fluxopark_records
			 SET data = CASE
			       WHEN $3 THEN jsonb_set($4::jsonb, '{id}', data->'id', true)
			       ELSE data || $4::jsonb
			     END,
			     updated_at = now()
			 WHERE collection = $1 AND id = $2
			 RETURNING data`,
			[collection, id, replace, JSON.stringify(data)]
		);
		return result.rows[0]?.data ?? null;
	}

	async delete(collection, id) {
		this.assertCollection(collection);
		const result = await this.pool.query(
			"DELETE FROM public.fluxopark_records WHERE collection = $1 AND id = $2",
			[collection, id]
		);
		return result.rowCount > 0;
	}

	async approvePartnerRequest(id, reviewedBy) {
		const client = await this.pool.connect();
		try {
			await client.query("BEGIN");
			const requestResult = await client.query(
				`SELECT data FROM public.fluxopark_records
				 WHERE collection = 'partnerRequests' AND id = $1
				 FOR UPDATE`,
				[id]
			);
			const partnerRequest = requestResult.rows[0]?.data;
			if (!partnerRequest) {
				const error = new Error("Solicitação de parceria não encontrada.");
				error.statusCode = 404;
				throw error;
			}
			if (partnerRequest.status !== "pending") {
				const error = new Error("Esta solicitação já foi analisada.");
				error.statusCode = 409;
				throw error;
			}

			const parkingId = `park-${id}`;
			const accountId = `partner-${id}`;
			const createdAt = new Date().toISOString();
			const records = [
				{
					collection: "parkings",
					id: parkingId,
					data: {...partnerRequest.parking, id: parkingId, partner: true, requestId: id}
				},
				...(partnerRequest.spots || []).map((spot, index) => {
					const spotId = `spot-${id}-${index + 1}`;
					return {collection: "spots", id: spotId, data: {...spot, id: spotId, parkingId}};
				}),
				{
					collection: "parkingAccounts",
					id: accountId,
					data: {
						id: accountId,
						email: partnerRequest.email,
						cnpj: partnerRequest.cnpj,
						passwordDigest: partnerRequest.passwordDigest,
						parkingIds: [parkingId],
						createdAt
					}
				}
			];

			for (const record of records) {
				await client.query(
					`INSERT INTO public.fluxopark_records (collection, id, data)
					 VALUES ($1, $2, $3::jsonb)`,
					[record.collection, record.id, JSON.stringify(record.data)]
				);
			}
			const reviewedRequest = {
				...partnerRequest,
				status: "approved",
				reviewedAt: createdAt,
				reviewedBy
			};
			await client.query(
				`UPDATE public.fluxopark_records SET data = $2::jsonb, updated_at = now()
				 WHERE collection = 'partnerRequests' AND id = $1`,
				[id, JSON.stringify(reviewedRequest)]
			);
			await client.query("COMMIT");
			return reviewedRequest;
		} catch (error) {
			try {
				await client.query("ROLLBACK");
			} catch (rollbackError) {
				console.error("Falha ao reverter a aprovação da parceria:", rollbackError.message);
			}
			throw error;
		} finally {
			client.release();
		}
	}
}

module.exports = {PostgresRepository};
