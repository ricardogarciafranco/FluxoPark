import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { once } from "node:events";
import { createApp } from "./app.js";

function createRepository(initialRecords = {}) {
	const collections = new Map(
		Object.entries(initialRecords).map(([name, records]) => [
			name,
			new Map(records.map(record => [record.id, structuredClone(record)]))
		])
	);
	const recordsFor = collection => {
		if (!collections.has(collection)) collections.set(collection, new Map());
		return collections.get(collection);
	};
	return {
		async list(collection) {
			return [...recordsFor(collection).values()];
		},
		async get(collection, id) {
			return recordsFor(collection).get(id) || null;
		},
		async findAccountByEmail(collection, email) {
			return [...recordsFor(collection).values()].find(record =>
				record.email.toLowerCase() === email.toLowerCase()
			) || null;
		},
		async create(collection, record) {
			if (recordsFor(collection).has(record.id)) {
				const error = new Error("duplicate");
				error.code = "23505";
				throw error;
			}
			recordsFor(collection).set(record.id, structuredClone(record));
			return record;
		},
		async update(collection, id, patch, replace = false) {
			const current = recordsFor(collection).get(id);
			if (!current) return null;
			const updated = replace ? {...patch, id} : {...current, ...patch, id};
			recordsFor(collection).set(id, updated);
			return updated;
		},
		async delete(collection, id) {
			return recordsFor(collection).delete(id);
		},
		async approvePartnerRequest(id, reviewedBy) {
			const request = recordsFor("partnerRequests").get(id);
			if (!request) {
				const error = new Error("Solicitação de parceria não encontrada.");
				error.statusCode = 404;
				throw error;
			}
			const updated = {...request, status: "approved", reviewedBy, reviewedAt: "2026-01-01T00:00:00.000Z"};
			recordsFor("partnerRequests").set(id, updated);
			return updated;
		}
	};
}

let server;
let baseUrl;

beforeEach(async () => {
	const repository = createRepository({
		users: [{
			id: "driver-1",
			email: "driver@example.test",
			name: "Driver",
			passwordDigest: "a".repeat(64)
		}],
		reservations: [{id: "reservation-1", status: "pending", paymentStatus: "pending"}],
		partnerRequests: [{
			id: "request-1",
			email: "partner@example.test",
			passwordDigest: "c".repeat(64),
			status: "pending"
		}]
	});
	server = createApp({repository, administratorRegistrationCode: "test-registration-code"}).listen(0);
	await once(server, "listening");
	baseUrl = `http://127.0.0.1:${server.address().port}`;
});

afterEach(async () => {
	await new Promise((resolve, reject) => {
		server.close(error => error ? reject(error) : resolve());
	});
});

describe("PostgreSQL API routes", () => {
	it("does not return account password digests", async () => {
		const response = await fetch(`${baseUrl}/users`);
		const accounts = await response.json();

		expect(response.status).toBe(200);
		expect(accounts).toEqual([{id: "driver-1", email: "driver@example.test", name: "Driver"}]);
	});

	it("supports collection create, partial update, and delete", async () => {
		const created = await fetch(`${baseUrl}/reservations`, {
			method: "POST",
			headers: {"Content-Type": "application/json"},
			body: JSON.stringify({id: "reservation-2", status: "pending"})
		});
		expect(created.status).toBe(201);

		const updated = await fetch(`${baseUrl}/reservations/reservation-2`, {
			method: "PATCH",
			headers: {"Content-Type": "application/json"},
			body: JSON.stringify({status: "confirmed"})
		});
		expect(await updated.json()).toEqual({id: "reservation-2", status: "confirmed"});

		const deleted = await fetch(`${baseUrl}/reservations/reservation-2`, {method: "DELETE"});
		expect(deleted.status).toBe(204);
	});

	it("authenticates accounts without returning their digest", async () => {
		const response = await fetch(`${baseUrl}/auth/login`, {
			method: "POST",
			headers: {"Content-Type": "application/json"},
			body: JSON.stringify({
				collection: "users",
				email: " DRIVER@example.test ",
				passwordDigest: "a".repeat(64)
			})
		});

		expect(response.status).toBe(200);
		expect(await response.json()).toEqual({
			id: "driver-1",
			email: "driver@example.test",
			name: "Driver"
		});
	});

	it("rejects incorrect credentials and administrator registration codes", async () => {
		const login = await fetch(`${baseUrl}/auth/login`, {
			method: "POST",
			headers: {"Content-Type": "application/json"},
			body: JSON.stringify({collection: "users", email: "driver@example.test", passwordDigest: "b".repeat(64)})
		});
		const registration = await fetch(`${baseUrl}/admin/register`, {
			method: "POST",
			headers: {"Content-Type": "application/json"},
			body: JSON.stringify({account: {}, registrationCode: "incorrect"})
		});

		expect(login.status).toBe(401);
		expect(registration.status).toBe(403);
	});

	it("keeps the database API disabled when configured for a production deployment", async () => {
		const disabledServer = createApp({
			repository: createRepository(),
			demoApiEnabled: false
		}).listen(0);
		await once(disabledServer, "listening");
		try {
			const response = await fetch(`http://127.0.0.1:${disabledServer.address().port}/parkings`);
			expect(response.status).toBe(503);
		} finally {
			await new Promise((resolve, reject) => {
				disabledServer.close(error => error ? reject(error) : resolve());
			});
		}
	});

	it("approves partner requests without exposing their password digest", async () => {
		const response = await fetch(`${baseUrl}/partnerRequests/request-1/approve`, {
			method: "POST",
			headers: {"Content-Type": "application/json"},
			body: JSON.stringify({reviewedBy: "admin-1"})
		});

		const result = await response.json();
		expect(response.status).toBe(200);
		expect(result).toMatchObject({
			id: "request-1",
			status: "approved",
			reviewedBy: "admin-1"
		});
		expect(result).not.toHaveProperty("passwordDigest");
	});
});
