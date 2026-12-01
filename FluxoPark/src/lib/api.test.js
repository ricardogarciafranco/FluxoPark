import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";

let createReservation;
let readCollection;

beforeAll(async () => {
	vi.stubGlobal("window", { location: { origin: "https://fluxopark.test" } });
	({ createReservation, readCollection } = await import("./api.js"));
});

afterEach(() => {
	vi.unstubAllGlobals();
});

describe("API requests", () => {
	it("reads collections and surfaces HTTP errors", async () => {
		vi.stubGlobal("fetch", vi.fn()
			.mockResolvedValueOnce({ ok: true, json: async () => [{ id: "parking-1" }] })
			.mockResolvedValueOnce({ ok: false, status: 503 }));

		await expect(readCollection("parkings")).resolves.toEqual([{ id: "parking-1" }]);
		await expect(readCollection("parkings")).rejects.toThrow("Falha ao consultar parkings (503).");
	});

	it("sends reservation data as JSON and returns the created record", async () => {
		const reservation = { id: "reservation-1" };
		vi.stubGlobal("fetch", vi.fn().mockResolvedValue({
			ok: true,
			json: async () => reservation
		}));

		await expect(createReservation(reservation)).resolves.toEqual(reservation);
		expect(fetch).toHaveBeenCalledWith("https://fluxopark.test/reservations", {
			method: "POST",
			headers: { "Content-Type": "application/json" },
			body: JSON.stringify(reservation)
		});
	});

	it("surfaces reservation API errors", async () => {
		vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: false, status: 500 }));

		await expect(createReservation({})).rejects.toThrow(
			"A API recusou o registro da reserva (500)."
		);
	});
});
