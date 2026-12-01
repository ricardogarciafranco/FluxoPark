const crypto = require("node:crypto");
const express = require("express");
const {ACCOUNT_COLLECTIONS, COLLECTIONS} = require("./database/collections");

function asyncRoute(handler) {
	return (request, response, next) => {
		Promise.resolve(handler(request, response, next)).catch(next);
	};
}

function publicRecord(record) {
	if (!record || typeof record !== "object") return record;
	const {passwordDigest, ...safeRecord} = record;
	return safeRecord;
}

function publicRecords(records) {
	return records.map(publicRecord);
}

function isRecord(value) {
	return value !== null && typeof value === "object" && !Array.isArray(value);
}

function safeEqual(left, right) {
	const leftBuffer = Buffer.from(typeof left === "string" ? left : "");
	const rightBuffer = Buffer.from(typeof right === "string" ? right : "");
	return leftBuffer.length === rightBuffer.length && crypto.timingSafeEqual(leftBuffer, rightBuffer);
}

function validDigest(value) {
	return typeof value === "string" && /^[a-f\d]{64}$/i.test(value);
}

function sendError(response, status, message) {
	return response.status(status).json({error: message});
}

function registerDatabaseRoutes(app, repository, administratorRegistrationCode) {
	app.post("/auth/login", asyncRoute(async (request, response) => {
		const {collection, email, passwordDigest} = request.body || {};
		if (!ACCOUNT_COLLECTIONS.has(collection) || typeof email !== "string" || !validDigest(passwordDigest)) {
			return sendError(response, 400, "Dados de acesso inválidos.");
		}
		const account = await repository.findAccountByEmail(collection, email.trim().toLowerCase());
		if (!account || !safeEqual(account.passwordDigest, passwordDigest)) {
			return sendError(response, 401, "E-mail ou senha incorretos.");
		}
		return response.json(publicRecord(account));
	}));

	app.post("/admin/register", asyncRoute(async (request, response) => {
		if (!administratorRegistrationCode) {
			return sendError(response, 503, "O cadastro de administradores não está configurado.");
		}
		const {account, registrationCode} = request.body || {};
		if (!safeEqual(registrationCode, administratorRegistrationCode)) {
			return sendError(response, 403, "Código de administrador inválido.");
		}
		if (!isRecord(account) || typeof account.id !== "string" || typeof account.name !== "string" ||
			typeof account.email !== "string" || typeof account.cpf !== "string" ||
			!validDigest(account.passwordDigest)) {
			return sendError(response, 400, "Dados de administrador incompletos.");
		}
		const administrators = await repository.list("administrators");
		if (administrators.some(item =>
			item.email?.toLowerCase() === account.email.toLowerCase() || item.cpf === account.cpf
		)) {
			return sendError(response, 409, "Já existe um administrador com este e-mail ou CPF.");
		}
		const created = await repository.create("administrators", account);
		return response.status(201).json(publicRecord(created));
	}));

	app.post("/partnerRequests/:id/approve", asyncRoute(async (request, response) => {
		const {reviewedBy} = request.body || {};
		if (typeof reviewedBy !== "string" || !reviewedBy) {
			return sendError(response, 400, "Administrador responsável não informado.");
		}
		const updated = await repository.approvePartnerRequest(request.params.id, reviewedBy);
		return response.json(publicRecord(updated));
	}));

	app.get("/:collection", asyncRoute(async (request, response) => {
		const records = await repository.list(request.params.collection);
		return response.json(publicRecords(records));
	}));

	app.get("/:collection/:id", asyncRoute(async (request, response) => {
		const record = await repository.get(request.params.collection, request.params.id);
		if (!record) return sendError(response, 404, "Registro não encontrado.");
		return response.json(publicRecord(record));
	}));

	app.post("/:collection", asyncRoute(async (request, response) => {
		if (!isRecord(request.body)) return sendError(response, 400, "O corpo deve ser um objeto JSON.");
		const created = await repository.create(request.params.collection, request.body);
		return response.status(201).json(publicRecord(created));
	}));

	app.put("/:collection/:id", asyncRoute(async (request, response) => {
		if (!isRecord(request.body)) return sendError(response, 400, "O corpo deve ser um objeto JSON.");
		const updated = await repository.update(request.params.collection, request.params.id, request.body, true);
		if (!updated) return sendError(response, 404, "Registro não encontrado.");
		return response.json(publicRecord(updated));
	}));

	app.patch("/:collection/:id", asyncRoute(async (request, response) => {
		if (!isRecord(request.body)) return sendError(response, 400, "O corpo deve ser um objeto JSON.");
		const updated = await repository.update(request.params.collection, request.params.id, request.body);
		if (!updated) return sendError(response, 404, "Registro não encontrado.");
		return response.json(publicRecord(updated));
	}));

	app.delete("/:collection/:id", asyncRoute(async (request, response) => {
		const deleted = await repository.delete(request.params.collection, request.params.id);
		if (!deleted) return sendError(response, 404, "Registro não encontrado.");
		return response.status(204).end();
	}));
}

function registerLocalRoutes(app, localDbPath, administratorRegistrationCode) {
	const jsonServer = require("json-server");
	const router = jsonServer.router(localDbPath);
	app.use(jsonServer.defaults());
	app.use(jsonServer.bodyParser);

	app.post("/auth/login", (request, response) => {
		const {collection, email, passwordDigest} = request.body || {};
		if (!ACCOUNT_COLLECTIONS.has(collection) || typeof email !== "string" || !validDigest(passwordDigest)) {
			return sendError(response, 400, "Dados de acesso inválidos.");
		}
		const account = router.db.get(collection).find(item =>
			item.email?.toLowerCase() === email.trim().toLowerCase() && safeEqual(item.passwordDigest, passwordDigest)
		).value();
		if (!account) return sendError(response, 401, "E-mail ou senha incorretos.");
		return response.json(publicRecord(account));
	});

	app.post("/admin/register", (request, response) => {
		const {account, registrationCode} = request.body || {};
		if (!safeEqual(registrationCode, administratorRegistrationCode)) {
			return sendError(response, 403, "Código de administrador inválido.");
		}
		if (!isRecord(account) || typeof account.id !== "string" || typeof account.name !== "string" ||
			typeof account.email !== "string" || typeof account.cpf !== "string" ||
			!validDigest(account.passwordDigest)) {
			return sendError(response, 400, "Dados de administrador incompletos.");
		}
		const administrators = router.db.get("administrators");
		if (administrators.value().some(item =>
			item.email.toLowerCase() === account.email.toLowerCase() || item.cpf === account.cpf
		)) {
			return sendError(response, 409, "Já existe um administrador com este e-mail ou CPF.");
		}
		administrators.push(account).write();
		return response.status(201).json(publicRecord(account));
	});

	app.post("/partnerRequests/:id/approve", (request, response) => {
		const {reviewedBy} = request.body || {};
		if (typeof reviewedBy !== "string" || !reviewedBy) {
			return sendError(response, 400, "Administrador responsável não informado.");
		}
		const partnerRequest = router.db.get("partnerRequests").find({id: request.params.id}).value();
		if (!partnerRequest) return sendError(response, 404, "Solicitação de parceria não encontrada.");
		if (partnerRequest.status !== "pending") return sendError(response, 409, "Esta solicitação já foi analisada.");

		const parkingId = `park-${partnerRequest.id}`;
		const accountId = `partner-${partnerRequest.id}`;
		const createdAt = new Date().toISOString();
		if (!router.db.get("parkings").find({id: parkingId}).value()) {
			router.db.get("parkings").push({
				...partnerRequest.parking, id: parkingId, partner: true, requestId: partnerRequest.id
			}).write();
		}
		(partnerRequest.spots || []).forEach((spot, index) => {
			const spotId = `spot-${partnerRequest.id}-${index + 1}`;
			if (!router.db.get("spots").find({id: spotId}).value()) {
				router.db.get("spots").push({...spot, id: spotId, parkingId}).write();
			}
		});
		if (!router.db.get("parkingAccounts").find({id: accountId}).value()) {
			router.db.get("parkingAccounts").push({
				id: accountId,
				email: partnerRequest.email,
				cnpj: partnerRequest.cnpj,
				passwordDigest: partnerRequest.passwordDigest,
				parkingIds: [parkingId],
				createdAt
			}).write();
		}
		const updated = router.db.get("partnerRequests").find({id: partnerRequest.id}).assign({
			status: "approved",
			reviewedAt: createdAt,
			reviewedBy
		}).write();
		return response.json(publicRecord(updated));
	});

	app.use(router);
}

function createApp({
	repository,
	administratorRegistrationCode = "",
	demoApiEnabled = true,
	staticDirectory,
	localDbPath
} = {}) {
	const app = express();
	if (staticDirectory) app.use(express.static(staticDirectory));
	app.use(express.json({limit: "1mb"}));

	if (repository) {
		if (!demoApiEnabled) {
			app.use((request, response) =>
				sendError(response, 503, "A API demonstrativa está desativada neste ambiente.")
			);
		} else {
			registerDatabaseRoutes(app, repository, administratorRegistrationCode);
		}
	} else {
		registerLocalRoutes(app, localDbPath || "db.json", administratorRegistrationCode);
	}

	app.use((error, request, response, next) => {
		if (response.headersSent) return next(error);
		if (error.code === "23505") return sendError(response, 409, "Já existe um registro com esses dados.");
		const status = Number(error.statusCode) || 500;
		if (status >= 500) console.error("Erro na API:", error.message);
		return sendError(response, status, status >= 500 ? "Erro interno ao acessar os dados." : error.message);
	});

	return app;
}

module.exports = {createApp, publicRecord};
