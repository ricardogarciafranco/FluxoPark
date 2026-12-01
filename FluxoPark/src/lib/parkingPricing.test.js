import { describe, expect, it } from "vitest";
import {
	calculateReservationPrice,
	getHourlyRate,
	normalizeRateTierLimits
} from "./parkingPricing.js";

const rates = {
	Coberta: { upTo1Hour: 10, upTo4Hours: 8, over4Hours: 6 },
	Descoberta: { upTo1Hour: 7, upTo4Hours: 5, over4Hours: 3 }
};

describe("parking pricing", () => {
	it("selects the correct rate at each tier boundary", () => {
		expect(getHourlyRate(rates, "Coberta", 1)).toBe(10);
		expect(getHourlyRate(rates, "Coberta", 4)).toBe(8);
		expect(getHourlyRate(rates, "Coberta", 4.01)).toBe(6);
	});

	it("uses the highest rate among selected features and rounds the total to cents", () => {
		expect(calculateReservationPrice(rates, ["Coberta", "Descoberta"], 1.333)).toEqual({
			hourlyRate: 8,
			total: 10.66
		});
	});

	it("falls back to the default tier limits when configured limits are invalid", () => {
		expect(normalizeRateTierLimits({ first: 4, second: 4 })).toEqual({ first: 1, second: 4 });
	});
});
