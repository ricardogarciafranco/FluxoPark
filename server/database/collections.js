const COLLECTIONS = [
	"parkings",
	"spots",
	"reservations",
	"reviews",
	"users",
	"parkingAccounts",
	"administrators",
	"paymentMethods",
	"reports",
	"partnerRequests"
];

const ACCOUNT_COLLECTIONS = new Set(["users", "parkingAccounts", "administrators"]);

module.exports = {ACCOUNT_COLLECTIONS, COLLECTIONS};
