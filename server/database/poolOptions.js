function poolOptions(connectionString) {
	return {
		connectionString,
		max: 5,
		connectionTimeoutMillis: 5000,
		ssl: process.env.DATABASE_SSL === "false" ? false : {rejectUnauthorized: true}
	};
}

module.exports = {poolOptions};
