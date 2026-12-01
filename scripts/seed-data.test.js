import { describe, expect, it } from "vitest";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const {loadSeedRecords} = require("./seed-data.js");

describe("mock seed data", () => {
	it("combines local collections and mock profiles without duplicate record keys", () => {
		const records = loadSeedRecords();
		const recordKeys = records.map(record => `${record.collection}:${record.id}`);
		const numericReservation = records.find(record =>
			record.collection === "reservations" && typeof record.data.id === "number"
		);

		expect(new Set(recordKeys).size).toBe(records.length);
		expect(numericReservation.id).toBe(String(numericReservation.data.id));
		expect(records).toEqual(expect.arrayContaining([
			expect.objectContaining({collection: "users", id: "mock-driver"}),
			expect.objectContaining({collection: "parkingAccounts", id: "mock-parking-partner"}),
			expect.objectContaining({collection: "administrators", id: "mock-administrator"})
		]));
	});
});
