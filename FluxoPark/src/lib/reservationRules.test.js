import { describe, expect, it } from "vitest";
import { createReservationInterval } from "./reservationRules.js";

describe("reservation interval", () => {
	it("creates a valid same-day interval and reports its duration", () => {
		const interval = createReservationInterval("2026-07-14", "08:00", "10:30", false);

		expect(interval).not.toBeNull();
		expect(interval.durationHours).toBe(2.5);
	});

	it("only rolls the end time into the next day when overnight parking is allowed", () => {
		expect(createReservationInterval("2026-07-14", "22:00", "02:00", false)).toBeNull();
		expect(createReservationInterval("2026-07-14", "22:00", "02:00", true).durationHours).toBe(4);
	});

	it("rejects incomplete dates and intervals longer than 24 hours", () => {
		expect(createReservationInterval("2026-07-14", "", "10:00", true)).toBeNull();
		expect(createReservationInterval("2026-07-14", "08:00", "09:00", true, "2026-07-15")).toBeNull();
	});
});
