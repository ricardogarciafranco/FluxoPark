CREATE TABLE IF NOT EXISTS public.fluxopark_records (
	collection text NOT NULL CHECK (collection IN (
		'parkings',
		'spots',
		'reservations',
		'reviews',
		'users',
		'parkingAccounts',
		'administrators',
		'paymentMethods',
		'reports',
		'partnerRequests'
	)),
	id text NOT NULL,
	data jsonb NOT NULL CHECK (jsonb_typeof(data) = 'object'),
	created_at timestamptz NOT NULL DEFAULT now(),
	updated_at timestamptz NOT NULL DEFAULT now(),
	PRIMARY KEY (collection, id)
);

CREATE UNIQUE INDEX IF NOT EXISTS fluxopark_records_account_email_unique
	ON public.fluxopark_records (collection, lower(data->>'email'))
	WHERE collection IN ('users', 'parkingAccounts', 'administrators')
		AND NULLIF(data->>'email', '') IS NOT NULL;

CREATE UNIQUE INDEX IF NOT EXISTS fluxopark_records_administrator_cpf_unique
	ON public.fluxopark_records (data->>'cpf')
	WHERE collection = 'administrators' AND NULLIF(data->>'cpf', '') IS NOT NULL;

CREATE UNIQUE INDEX IF NOT EXISTS fluxopark_records_parking_account_cnpj_unique
	ON public.fluxopark_records (data->>'cnpj')
	WHERE collection = 'parkingAccounts' AND NULLIF(data->>'cnpj', '') IS NOT NULL;

ALTER TABLE public.fluxopark_records ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.fluxopark_records FROM PUBLIC, anon, authenticated;
GRANT ALL ON TABLE public.fluxopark_records TO service_role;
