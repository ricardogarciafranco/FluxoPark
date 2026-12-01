import { describe, expect, it } from "vitest";
import { reservationSchema } from "./reservationSchema.js";

describe("reservation form validation", () => {
	it("trims valid customer details", () => {
		const result = reservationSchema.safeParse({
			reservationDate: "2026-07-14",
			driverName: "  Alex Motorista  ",
			driverEmail: "  alex@example.test  ",
			driverPhone: "  +55 21 90000-0000  "
		});

		expect(result.success).toBe(true);
		expect(result.data.driverName).toBe("Alex Motorista");
		expect(result.data.driverEmail).toBe("alex@example.test");
	});

	it("rejects malformed email and too-short names", () => {
		const result = reservationSchema.safeParse({
			reservationDate: "2026-07-14",
			driverName: "A",
			driverEmail: "not-an-email",
			driverPhone: "12345678"
		});

		expect(result.success).toBe(false);
		expect(result.error.issues.map(issue => issue.path[0])).toEqual(
			expect.arrayContaining(["driverName", "driverEmail"])
		);
	});
});
