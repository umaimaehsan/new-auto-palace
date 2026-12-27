--
-- PostgreSQL database dump
--

\restrict aID4QrotqmDylmeEb4eNn85YWkgcNxX5tTrLcr2yDAZXklkUAzF4H308BV757h0

-- Dumped from database version 16.16 (Ubuntu 16.16-0ubuntu0.24.04.1)
-- Dumped by pg_dump version 16.16 (Ubuntu 16.16-0ubuntu0.24.04.1)

SET statement_timeout = 0;
SET lock_timeout = 0;
SET idle_in_transaction_session_timeout = 0;
SET client_encoding = 'UTF8';
SET standard_conforming_strings = on;
SELECT pg_catalog.set_config('search_path', '', false);
SET check_function_bodies = false;
SET xmloption = content;
SET client_min_messages = warning;
SET row_security = off;

--
-- Name: uuid-ossp; Type: EXTENSION; Schema: -; Owner: -
--

CREATE EXTENSION IF NOT EXISTS "uuid-ossp" WITH SCHEMA public;


--
-- Name: EXTENSION "uuid-ossp"; Type: COMMENT; Schema: -; Owner: -
--

COMMENT ON EXTENSION "uuid-ossp" IS 'generate universally unique identifiers (UUIDs)';


SET default_tablespace = '';

SET default_table_access_method = heap;

--
-- Name: audit_logs; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.audit_logs (
    id uuid DEFAULT public.uuid_generate_v4() NOT NULL,
    user_id uuid,
    username character varying(60),
    role_name character varying(40),
    action character varying(40) NOT NULL,
    entity_type character varying(40) NOT NULL,
    entity_id character varying(64),
    entity_label character varying(160),
    outcome character varying(10) DEFAULT 'success'::character varying NOT NULL,
    details jsonb,
    ip_address character varying(64),
    workstation character varying(40),
    created_at timestamp with time zone DEFAULT now() NOT NULL
);


--
-- Name: customer_ledger_entries; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.customer_ledger_entries (
    id integer NOT NULL,
    customer_id uuid NOT NULL,
    entry_type character varying(12) NOT NULL,
    debit numeric(14,2) DEFAULT '0'::numeric NOT NULL,
    credit numeric(14,2) DEFAULT '0'::numeric NOT NULL,
    balance_after numeric(14,2) NOT NULL,
    reference_type character varying(30),
    reference_id character varying(64),
    description character varying(300),
    entry_date date NOT NULL,
    created_by_id uuid,
    created_by_username character varying(60),
    created_at timestamp with time zone DEFAULT now() NOT NULL
);


--
-- Name: customer_ledger_entries_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.customer_ledger_entries_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: customer_ledger_entries_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.customer_ledger_entries_id_seq OWNED BY public.customer_ledger_entries.id;


--
-- Name: customer_payments; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.customer_payments (
    id uuid DEFAULT public.uuid_generate_v4() NOT NULL,
    customer_id uuid NOT NULL,
    amount numeric(14,2) NOT NULL,
    method character varying(10) NOT NULL,
    reference character varying(80),
    payment_date date NOT NULL,
    note character varying(300),
    received_by_id uuid,
    received_by_username character varying(60),
    created_at timestamp with time zone DEFAULT now() NOT NULL
);


--
-- Name: customers; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.customers (
    id uuid DEFAULT public.uuid_generate_v4() NOT NULL,
    code character varying(20) NOT NULL,
    name character varying(160) NOT NULL,
    phone character varying(20),
    email character varying(254),
    customer_type character varying(12) DEFAULT 'retail'::character varying NOT NULL,
    city character varying(80),
    address character varying(300),
    notes text,
    credit_limit numeric(14,2) DEFAULT '0'::numeric NOT NULL,
    is_walk_in boolean DEFAULT false NOT NULL,
    is_active boolean DEFAULT true NOT NULL,
    created_at timestamp without time zone DEFAULT now() NOT NULL,
    updated_at timestamp without time zone DEFAULT now() NOT NULL
);


--
-- Name: dashboard_tasks; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.dashboard_tasks (
    id uuid DEFAULT public.uuid_generate_v4() NOT NULL,
    title character varying(160) NOT NULL,
    description character varying(500),
    due_date date,
    status character varying(12) DEFAULT 'pending'::character varying NOT NULL,
    created_by_id uuid NOT NULL,
    created_by_username character varying(60) NOT NULL,
    completed_at timestamp with time zone,
    completed_by_username character varying(60),
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL
);


--
-- Name: document_sequences; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.document_sequences (
    sequence_key character varying(30) NOT NULL,
    last_value integer DEFAULT 0 NOT NULL
);


--
-- Name: import_batches; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.import_batches (
    id uuid DEFAULT public.uuid_generate_v4() NOT NULL,
    file_name character varying(160) NOT NULL,
    total_rows integer NOT NULL,
    imported integer NOT NULL,
    skipped integer NOT NULL,
    user_id uuid,
    username character varying(60),
    created_at timestamp with time zone DEFAULT now() NOT NULL
);


--
-- Name: manufacturers; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.manufacturers (
    id uuid DEFAULT public.uuid_generate_v4() NOT NULL,
    name character varying(80) NOT NULL,
    is_active boolean DEFAULT true NOT NULL
);


--
-- Name: notifications; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.notifications (
    id uuid DEFAULT public.uuid_generate_v4() NOT NULL,
    user_id uuid NOT NULL,
    type character varying(20) NOT NULL,
    params jsonb NOT NULL,
    url character varying(200) NOT NULL,
    dedupe_key character varying(100),
    read_at timestamp with time zone,
    created_at timestamp with time zone DEFAULT now() NOT NULL
);


--
-- Name: origins; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.origins (
    id uuid DEFAULT public.uuid_generate_v4() NOT NULL,
    country_name character varying(60) NOT NULL
);


--
-- Name: password_reset_tokens; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.password_reset_tokens (
    id uuid DEFAULT public.uuid_generate_v4() NOT NULL,
    user_id uuid NOT NULL,
    token_hash character varying(64) NOT NULL,
    expires_at timestamp with time zone NOT NULL,
    used_at timestamp with time zone,
    created_at timestamp with time zone DEFAULT now() NOT NULL
);


--
-- Name: permissions; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.permissions (
    id uuid DEFAULT public.uuid_generate_v4() NOT NULL,
    code character varying(80) NOT NULL,
    module character varying(80) NOT NULL,
    label character varying(120) NOT NULL,
    description text,
    sensitive boolean DEFAULT false NOT NULL
);


--
-- Name: product_barcodes; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.product_barcodes (
    id uuid DEFAULT public.uuid_generate_v4() NOT NULL,
    product_id uuid NOT NULL,
    barcode character varying(64) NOT NULL,
    is_primary boolean DEFAULT false NOT NULL
);


--
-- Name: product_categories; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.product_categories (
    id uuid DEFAULT public.uuid_generate_v4() NOT NULL,
    name character varying(80) NOT NULL,
    is_active boolean DEFAULT true NOT NULL
);


--
-- Name: product_compatibilities; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.product_compatibilities (
    id uuid DEFAULT public.uuid_generate_v4() NOT NULL,
    product_id uuid NOT NULL,
    vehicle_model_id uuid NOT NULL,
    year_from smallint,
    year_to smallint,
    engine character varying(60),
    variant character varying(60)
);


--
-- Name: product_part_numbers; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.product_part_numbers (
    id uuid DEFAULT public.uuid_generate_v4() NOT NULL,
    product_id uuid NOT NULL,
    part_number character varying(60) NOT NULL,
    number_type character varying(20) DEFAULT 'OEM'::character varying NOT NULL
);


--
-- Name: products; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.products (
    id uuid DEFAULT public.uuid_generate_v4() NOT NULL,
    name character varying(160) NOT NULL,
    sku character varying(40) NOT NULL,
    category_id uuid NOT NULL,
    manufacturer_id uuid,
    origin_id uuid,
    unit_id uuid NOT NULL,
    quality character varying(12) DEFAULT 'Aftermarket'::character varying NOT NULL,
    description text,
    sale_price numeric(12,2) NOT NULL,
    wholesale_price numeric(12,2),
    cost_price numeric(12,2) DEFAULT '0'::numeric NOT NULL,
    minimum_stock numeric(12,3) DEFAULT '0'::numeric NOT NULL,
    rack_location character varying(60),
    current_stock numeric(12,3) DEFAULT '0'::numeric NOT NULL,
    is_active boolean DEFAULT true NOT NULL,
    created_at timestamp without time zone DEFAULT now() NOT NULL,
    updated_at timestamp without time zone DEFAULT now() NOT NULL
);


--
-- Name: purchase_items; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.purchase_items (
    id uuid DEFAULT public.uuid_generate_v4() NOT NULL,
    purchase_id uuid NOT NULL,
    product_id uuid NOT NULL,
    line_no integer DEFAULT 0 NOT NULL,
    product_name character varying(160) NOT NULL,
    product_sku character varying(40) NOT NULL,
    quantity numeric(12,3) NOT NULL,
    unit_cost numeric(12,2) NOT NULL,
    line_total numeric(14,2) NOT NULL
);


--
-- Name: purchases; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.purchases (
    id uuid DEFAULT public.uuid_generate_v4() NOT NULL,
    purchase_number character varying(20) NOT NULL,
    supplier_id uuid NOT NULL,
    supplier_invoice_no character varying(60),
    purchase_date date NOT NULL,
    status character varying(12) DEFAULT 'draft'::character varying NOT NULL,
    subtotal numeric(14,2) DEFAULT '0'::numeric NOT NULL,
    discount numeric(14,2) DEFAULT '0'::numeric NOT NULL,
    freight numeric(14,2) DEFAULT '0'::numeric NOT NULL,
    total numeric(14,2) DEFAULT '0'::numeric NOT NULL,
    paid_amount numeric(14,2) DEFAULT '0'::numeric NOT NULL,
    payment_method character varying(12),
    notes text,
    created_by_id uuid,
    created_by_username character varying(60),
    posted_at timestamp with time zone,
    cancelled_at timestamp with time zone,
    cancel_reason text,
    cancelled_by_username character varying(60),
    created_at timestamp without time zone DEFAULT now() NOT NULL,
    updated_at timestamp without time zone DEFAULT now() NOT NULL
);


--
-- Name: push_subscriptions; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.push_subscriptions (
    id uuid DEFAULT public.uuid_generate_v4() NOT NULL,
    user_id uuid NOT NULL,
    endpoint character varying(1000) NOT NULL,
    p256dh character varying(200) NOT NULL,
    auth character varying(100) NOT NULL,
    lang character varying(2) DEFAULT 'en'::character varying NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL
);


--
-- Name: role_permissions; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.role_permissions (
    role_id uuid NOT NULL,
    permission_id uuid NOT NULL
);


--
-- Name: roles; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.roles (
    id uuid DEFAULT public.uuid_generate_v4() NOT NULL,
    name character varying(40) NOT NULL,
    display_name character varying(80) NOT NULL,
    description text,
    is_system boolean DEFAULT true NOT NULL,
    created_at timestamp without time zone DEFAULT now() NOT NULL,
    updated_at timestamp without time zone DEFAULT now() NOT NULL
);


--
-- Name: sale_items; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.sale_items (
    id uuid DEFAULT public.uuid_generate_v4() NOT NULL,
    sale_id uuid NOT NULL,
    product_id uuid NOT NULL,
    product_name character varying(160) NOT NULL,
    product_sku character varying(40) NOT NULL,
    quantity numeric(12,3) NOT NULL,
    unit_price numeric(12,2) NOT NULL,
    line_total numeric(14,2) NOT NULL
);


--
-- Name: sales; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.sales (
    id uuid DEFAULT public.uuid_generate_v4() NOT NULL,
    invoice_number character varying(30) NOT NULL,
    customer_id uuid NOT NULL,
    sale_date date NOT NULL,
    status character varying(12) DEFAULT 'posted'::character varying NOT NULL,
    subtotal numeric(14,2) DEFAULT '0'::numeric NOT NULL,
    discount numeric(14,2) DEFAULT '0'::numeric NOT NULL,
    total numeric(14,2) DEFAULT '0'::numeric NOT NULL,
    paid_amount numeric(14,2) DEFAULT '0'::numeric NOT NULL,
    payment_method character varying(30),
    notes text,
    created_by_id uuid,
    created_by_username character varying(60),
    created_at timestamp with time zone DEFAULT now() NOT NULL
);


--
-- Name: sales_payments; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.sales_payments (
    id uuid DEFAULT public.uuid_generate_v4() NOT NULL,
    sale_id uuid NOT NULL,
    amount numeric(14,2) NOT NULL,
    method character varying(30) NOT NULL,
    transaction_reference character varying(100),
    verified_by_id uuid,
    verified_by_username character varying(60),
    created_at timestamp with time zone DEFAULT now() NOT NULL
);


--
-- Name: sales_return_items; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.sales_return_items (
    id uuid DEFAULT public.uuid_generate_v4() NOT NULL,
    return_id uuid NOT NULL,
    sale_item_id uuid NOT NULL,
    product_id uuid NOT NULL,
    product_name character varying(160) NOT NULL,
    product_sku character varying(40) NOT NULL,
    quantity numeric(12,3) NOT NULL,
    unit_price numeric(12,2) NOT NULL,
    line_total numeric(14,2) NOT NULL
);


--
-- Name: sales_returns; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.sales_returns (
    id uuid DEFAULT public.uuid_generate_v4() NOT NULL,
    sale_id uuid NOT NULL,
    return_number character varying(30) NOT NULL,
    return_date date NOT NULL,
    total numeric(14,2) NOT NULL,
    balance_adjusted numeric(14,2) DEFAULT '0'::numeric NOT NULL,
    refund_amount numeric(14,2) DEFAULT '0'::numeric NOT NULL,
    refund_method character varying(20) NOT NULL,
    refund_reference character varying(100),
    reason character varying(300),
    created_by_id uuid,
    created_by_username character varying(60),
    created_at timestamp with time zone DEFAULT now() NOT NULL
);


--
-- Name: stock_movements; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.stock_movements (
    id uuid DEFAULT public.uuid_generate_v4() NOT NULL,
    product_id uuid NOT NULL,
    movement_type character varying(20) NOT NULL,
    quantity_change numeric(12,3) NOT NULL,
    quantity_before numeric(12,3) NOT NULL,
    quantity_after numeric(12,3) NOT NULL,
    reference_type character varying(30),
    reference_id character varying(64),
    reason text,
    user_id uuid,
    username character varying(60),
    workstation character varying(40),
    created_at timestamp with time zone DEFAULT now() NOT NULL
);


--
-- Name: supplier_ledger_entries; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.supplier_ledger_entries (
    id integer NOT NULL,
    supplier_id uuid NOT NULL,
    entry_type character varying(20) NOT NULL,
    debit numeric(14,2) DEFAULT '0'::numeric NOT NULL,
    credit numeric(14,2) DEFAULT '0'::numeric NOT NULL,
    balance_after numeric(14,2) NOT NULL,
    reference_type character varying(30),
    reference_id character varying(64),
    description character varying(300),
    entry_date date NOT NULL,
    created_by_id uuid,
    created_by_username character varying(60),
    created_at timestamp with time zone DEFAULT now() NOT NULL
);


--
-- Name: supplier_ledger_entries_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.supplier_ledger_entries_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: supplier_ledger_entries_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.supplier_ledger_entries_id_seq OWNED BY public.supplier_ledger_entries.id;


--
-- Name: supplier_payments; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.supplier_payments (
    id uuid DEFAULT public.uuid_generate_v4() NOT NULL,
    supplier_id uuid NOT NULL,
    purchase_id uuid,
    amount numeric(14,2) NOT NULL,
    method character varying(12) NOT NULL,
    reference character varying(80),
    payment_date date NOT NULL,
    note character varying(300),
    created_by_id uuid,
    created_by_username character varying(60),
    created_at timestamp with time zone DEFAULT now() NOT NULL
);


--
-- Name: suppliers; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.suppliers (
    id uuid DEFAULT public.uuid_generate_v4() NOT NULL,
    name character varying(160) NOT NULL,
    contact_person character varying(120),
    phone character varying(30) NOT NULL,
    city character varying(80),
    address character varying(300),
    notes text,
    is_active boolean DEFAULT true NOT NULL,
    created_at timestamp without time zone DEFAULT now() NOT NULL,
    updated_at timestamp without time zone DEFAULT now() NOT NULL
);


--
-- Name: units; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.units (
    id uuid DEFAULT public.uuid_generate_v4() NOT NULL,
    name character varying(40) NOT NULL,
    abbreviation character varying(12) NOT NULL
);


--
-- Name: users; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.users (
    id uuid DEFAULT public.uuid_generate_v4() NOT NULL,
    full_name character varying(100) NOT NULL,
    username character varying(30) NOT NULL,
    email character varying(120),
    phone character varying(25),
    employee_code character varying(20),
    password_hash character varying(100) NOT NULL,
    role_id uuid NOT NULL,
    status character varying(12) DEFAULT 'active'::character varying NOT NULL,
    must_change_password boolean DEFAULT true NOT NULL,
    assigned_workstation character varying(40),
    token_version integer DEFAULT 0 NOT NULL,
    last_login_at timestamp with time zone,
    created_at timestamp without time zone DEFAULT now() NOT NULL,
    updated_at timestamp without time zone DEFAULT now() NOT NULL,
    deleted_at timestamp without time zone
);


--
-- Name: vehicle_brands; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.vehicle_brands (
    id uuid DEFAULT public.uuid_generate_v4() NOT NULL,
    name character varying(60) NOT NULL
);


--
-- Name: vehicle_models; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.vehicle_models (
    id uuid DEFAULT public.uuid_generate_v4() NOT NULL,
    name character varying(60) NOT NULL,
    vehicle_brand_id uuid NOT NULL
);


--
-- Name: customer_ledger_entries id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.customer_ledger_entries ALTER COLUMN id SET DEFAULT nextval('public.customer_ledger_entries_id_seq'::regclass);


--
-- Name: supplier_ledger_entries id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.supplier_ledger_entries ALTER COLUMN id SET DEFAULT nextval('public.supplier_ledger_entries_id_seq'::regclass);


--
-- Name: products PK_0806c755e0aca124e67c0cf6d7d; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.products
    ADD CONSTRAINT "PK_0806c755e0aca124e67c0cf6d7d" PRIMARY KEY (id);


--
-- Name: customers PK_133ec679a801fab5e070f73d3ea; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.customers
    ADD CONSTRAINT "PK_133ec679a801fab5e070f73d3ea" PRIMARY KEY (id);


--
-- Name: manufacturers PK_138520de32c379a48e703441975; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.manufacturers
    ADD CONSTRAINT "PK_138520de32c379a48e703441975" PRIMARY KEY (id);


--
-- Name: sales_payments PK_15b2f25eca568e9aeaa9dc4fefa; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.sales_payments
    ADD CONSTRAINT "PK_15b2f25eca568e9aeaa9dc4fefa" PRIMARY KEY (id);


--
-- Name: audit_logs PK_1bb179d048bbc581caa3b013439; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.audit_logs
    ADD CONSTRAINT "PK_1bb179d048bbc581caa3b013439" PRIMARY KEY (id);


--
-- Name: vehicle_models PK_1c01752184334fdbcae9bbaa67f; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.vehicle_models
    ADD CONSTRAINT "PK_1c01752184334fdbcae9bbaa67f" PRIMARY KEY (id);


--
-- Name: purchases PK_1d55032f37a34c6eceacbbca6b8; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.purchases
    ADD CONSTRAINT "PK_1d55032f37a34c6eceacbbca6b8" PRIMARY KEY (id);


--
-- Name: role_permissions PK_25d24010f53bb80b78e412c9656; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.role_permissions
    ADD CONSTRAINT "PK_25d24010f53bb80b78e412c9656" PRIMARY KEY (role_id, permission_id);


--
-- Name: product_part_numbers PK_355318b4780e6189d155cf3dfad; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.product_part_numbers
    ADD CONSTRAINT "PK_355318b4780e6189d155cf3dfad" PRIMARY KEY (id);


--
-- Name: vehicle_brands PK_3ede5be03b371734e1d8aa257c9; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.vehicle_brands
    ADD CONSTRAINT "PK_3ede5be03b371734e1d8aa257c9" PRIMARY KEY (id);


--
-- Name: product_barcodes PK_459d7d53aebb732e6c8460247d6; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.product_barcodes
    ADD CONSTRAINT "PK_459d7d53aebb732e6c8460247d6" PRIMARY KEY (id);


--
-- Name: customer_payments PK_49f9fc4bd44d957db20148928d1; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.customer_payments
    ADD CONSTRAINT "PK_49f9fc4bd44d957db20148928d1" PRIMARY KEY (id);


--
-- Name: sales PK_4f0bc990ae81dba46da680895ea; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.sales
    ADD CONSTRAINT "PK_4f0bc990ae81dba46da680895ea" PRIMARY KEY (id);


--
-- Name: stock_movements PK_57a26b190618550d8e65fb860e7; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.stock_movements
    ADD CONSTRAINT "PK_57a26b190618550d8e65fb860e7" PRIMARY KEY (id);


--
-- Name: sale_items PK_5a7dc5b4562a9e590528b3e08ab; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.sale_items
    ADD CONSTRAINT "PK_5a7dc5b4562a9e590528b3e08ab" PRIMARY KEY (id);


--
-- Name: units PK_5a8f2f064919b587d93936cb223; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.units
    ADD CONSTRAINT "PK_5a8f2f064919b587d93936cb223" PRIMARY KEY (id);


--
-- Name: sales_return_items PK_5beda5693c86f5f183d95eae76f; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.sales_return_items
    ADD CONSTRAINT "PK_5beda5693c86f5f183d95eae76f" PRIMARY KEY (id);


--
-- Name: import_batches PK_6162597a2576c03e04bb2c1a2dd; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.import_batches
    ADD CONSTRAINT "PK_6162597a2576c03e04bb2c1a2dd" PRIMARY KEY (id);


--
-- Name: notifications PK_6a72c3c0f683f6462415e653c3a; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.notifications
    ADD CONSTRAINT "PK_6a72c3c0f683f6462415e653c3a" PRIMARY KEY (id);


--
-- Name: product_categories PK_7069dac60d88408eca56fdc9e0c; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.product_categories
    ADD CONSTRAINT "PK_7069dac60d88408eca56fdc9e0c" PRIMARY KEY (id);


--
-- Name: push_subscriptions PK_757fc8f00c34f66832668dc2e53; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.push_subscriptions
    ADD CONSTRAINT "PK_757fc8f00c34f66832668dc2e53" PRIMARY KEY (id);


--
-- Name: supplier_payments PK_76e86f3194494faf999c652dbf9; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.supplier_payments
    ADD CONSTRAINT "PK_76e86f3194494faf999c652dbf9" PRIMARY KEY (id);


--
-- Name: sales_returns PK_7910eebccdade339a4e49fb002f; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.sales_returns
    ADD CONSTRAINT "PK_7910eebccdade339a4e49fb002f" PRIMARY KEY (id);


--
-- Name: customer_ledger_entries PK_85afa229bb092b5e50f743b4ddc; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.customer_ledger_entries
    ADD CONSTRAINT "PK_85afa229bb092b5e50f743b4ddc" PRIMARY KEY (id);


--
-- Name: product_compatibilities PK_87dddc7a63cfb6ae0f04ffcf173; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.product_compatibilities
    ADD CONSTRAINT "PK_87dddc7a63cfb6ae0f04ffcf173" PRIMARY KEY (id);


--
-- Name: permissions PK_920331560282b8bd21bb02290df; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.permissions
    ADD CONSTRAINT "PK_920331560282b8bd21bb02290df" PRIMARY KEY (id);


--
-- Name: document_sequences PK_98b383b5b2a93c6a4cf3d4eda54; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.document_sequences
    ADD CONSTRAINT "PK_98b383b5b2a93c6a4cf3d4eda54" PRIMARY KEY (sequence_key);


--
-- Name: dashboard_tasks PK_9e54276255e5801ee4d9cf00751; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.dashboard_tasks
    ADD CONSTRAINT "PK_9e54276255e5801ee4d9cf00751" PRIMARY KEY (id);


--
-- Name: users PK_a3ffb1c0c8416b9fc6f907b7433; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.users
    ADD CONSTRAINT "PK_a3ffb1c0c8416b9fc6f907b7433" PRIMARY KEY (id);


--
-- Name: suppliers PK_b70ac51766a9e3144f778cfe81e; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.suppliers
    ADD CONSTRAINT "PK_b70ac51766a9e3144f778cfe81e" PRIMARY KEY (id);


--
-- Name: roles PK_c1433d71a4838793a49dcad46ab; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.roles
    ADD CONSTRAINT "PK_c1433d71a4838793a49dcad46ab" PRIMARY KEY (id);


--
-- Name: supplier_ledger_entries PK_ccc449501857f8fbf948e89d04e; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.supplier_ledger_entries
    ADD CONSTRAINT "PK_ccc449501857f8fbf948e89d04e" PRIMARY KEY (id);


--
-- Name: password_reset_tokens PK_d16bebd73e844c48bca50ff8d3d; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.password_reset_tokens
    ADD CONSTRAINT "PK_d16bebd73e844c48bca50ff8d3d" PRIMARY KEY (id);


--
-- Name: purchase_items PK_e3d9bea880baad86ff6de3290da; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.purchase_items
    ADD CONSTRAINT "PK_e3d9bea880baad86ff6de3290da" PRIMARY KEY (id);


--
-- Name: origins PK_f36b46b5273c46c4e030ebd6ec2; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.origins
    ADD CONSTRAINT "PK_f36b46b5273c46c4e030ebd6ec2" PRIMARY KEY (id);


--
-- Name: manufacturers UQ_379a6015606c983f18c0b03e9e2; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.manufacturers
    ADD CONSTRAINT "UQ_379a6015606c983f18c0b03e9e2" UNIQUE (name);


--
-- Name: roles UQ_648e3f5447f725579d7d4ffdfb7; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.roles
    ADD CONSTRAINT "UQ_648e3f5447f725579d7d4ffdfb7" UNIQUE (name);


--
-- Name: permissions UQ_8dad765629e83229da6feda1c1d; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.permissions
    ADD CONSTRAINT "UQ_8dad765629e83229da6feda1c1d" UNIQUE (code);


--
-- Name: product_categories UQ_a75bfadcd8291a0538ab7abfdcf; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.product_categories
    ADD CONSTRAINT "UQ_a75bfadcd8291a0538ab7abfdcf" UNIQUE (name);


--
-- Name: product_barcodes UQ_b40a524ee855a959980c09b82eb; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.product_barcodes
    ADD CONSTRAINT "UQ_b40a524ee855a959980c09b82eb" UNIQUE (barcode);


--
-- Name: origins UQ_bc9b3aa2add5f1e5d1c5367953c; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.origins
    ADD CONSTRAINT "UQ_bc9b3aa2add5f1e5d1c5367953c" UNIQUE (country_name);


--
-- Name: units UQ_cd34e4bfea359fa09d997a0b87d; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.units
    ADD CONSTRAINT "UQ_cd34e4bfea359fa09d997a0b87d" UNIQUE (name);


--
-- Name: vehicle_brands UQ_d7a9a7fe16791a075d6c4f9bf56; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.vehicle_brands
    ADD CONSTRAINT "UQ_d7a9a7fe16791a075d6c4f9bf56" UNIQUE (name);


--
-- Name: IDX_0008bdfd174e533a3f98bf9af1; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX "IDX_0008bdfd174e533a3f98bf9af1" ON public.push_subscriptions USING btree (endpoint);


--
-- Name: IDX_17022daf3f885f7d35423e9971; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX "IDX_17022daf3f885f7d35423e9971" ON public.role_permissions USING btree (permission_id);


--
-- Name: IDX_178199805b901ccd220ab7740e; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX "IDX_178199805b901ccd220ab7740e" ON public.role_permissions USING btree (role_id);


--
-- Name: IDX_220694212ec38b4aa2fb02ed62; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX "IDX_220694212ec38b4aa2fb02ed62" ON public.supplier_payments USING btree (supplier_id);


--
-- Name: IDX_24af23eaffb9f518a79553876c; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX "IDX_24af23eaffb9f518a79553876c" ON public.sales_payments USING btree (sale_id);


--
-- Name: IDX_24f1a668f42cd7830714b25c76; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX "IDX_24f1a668f42cd7830714b25c76" ON public.dashboard_tasks USING btree (created_by_id, status, due_date);


--
-- Name: IDX_2c1bb05b80ddcc562cd28d826c; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX "IDX_2c1bb05b80ddcc562cd28d826c" ON public.stock_movements USING btree (product_id);


--
-- Name: IDX_2cd10fda8276bb995288acfbfb; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX "IDX_2cd10fda8276bb995288acfbfb" ON public.audit_logs USING btree (created_at);


--
-- Name: IDX_310667f935698fcd8cb319113a; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX "IDX_310667f935698fcd8cb319113a" ON public.notifications USING btree (user_id, created_at);


--
-- Name: IDX_39d70e5950a1ecd24b64303249; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX "IDX_39d70e5950a1ecd24b64303249" ON public.supplier_ledger_entries USING btree (entry_date);


--
-- Name: IDX_3f1da02a3f6f2c6bc753f85901; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX "IDX_3f1da02a3f6f2c6bc753f85901" ON public.sales USING btree (invoice_number);


--
-- Name: IDX_4e9381a2a744b9af40126ca77a; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX "IDX_4e9381a2a744b9af40126ca77a" ON public.notifications USING btree (user_id, dedupe_key) WHERE (dedupe_key IS NOT NULL);


--
-- Name: IDX_502e02e26c34f20da14c138448; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX "IDX_502e02e26c34f20da14c138448" ON public.purchases USING btree (purchase_number);


--
-- Name: IDX_52ac39dd8a28730c63aeb428c9; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX "IDX_52ac39dd8a28730c63aeb428c9" ON public.password_reset_tokens USING btree (user_id);


--
-- Name: IDX_5dd03307a3574b8be87f58d927; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX "IDX_5dd03307a3574b8be87f58d927" ON public.customer_ledger_entries USING btree (entry_date);


--
-- Name: IDX_607211d59b13e705a673a999ab; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX "IDX_607211d59b13e705a673a999ab" ON public.purchase_items USING btree (purchase_id);


--
-- Name: IDX_6771f119f1c06d2ccf38f23866; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX "IDX_6771f119f1c06d2ccf38f23866" ON public.push_subscriptions USING btree (user_id);


--
-- Name: IDX_7421efc125d95e413657efa3c6; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX "IDX_7421efc125d95e413657efa3c6" ON public.audit_logs USING btree (entity_type, entity_id);


--
-- Name: IDX_76ca2b91678e307d4ee9522147; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX "IDX_76ca2b91678e307d4ee9522147" ON public.sales_returns USING btree (sale_id);


--
-- Name: IDX_7dff3541bb075a4da462915541; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX "IDX_7dff3541bb075a4da462915541" ON public.suppliers USING btree (name, phone);


--
-- Name: IDX_8a1f0125bf8870d2a483574be9; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX "IDX_8a1f0125bf8870d2a483574be9" ON public.product_part_numbers USING btree (part_number);


--
-- Name: IDX_8defdb66f54797635db3fa0126; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX "IDX_8defdb66f54797635db3fa0126" ON public.sales USING btree (sale_date);


--
-- Name: IDX_91185d86d5d7557b19abbb2868; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX "IDX_91185d86d5d7557b19abbb2868" ON public.password_reset_tokens USING btree (token_hash);


--
-- Name: IDX_95c3bc76f43e59e43acae474b0; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX "IDX_95c3bc76f43e59e43acae474b0" ON public.supplier_ledger_entries USING btree (supplier_id);


--
-- Name: IDX_a55775f3996cfc226ed0411d91; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX "IDX_a55775f3996cfc226ed0411d91" ON public.customers USING btree (phone) WHERE (phone IS NOT NULL);


--
-- Name: IDX_ac7d399dd6480c88b4b3c084ac; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX "IDX_ac7d399dd6480c88b4b3c084ac" ON public.dashboard_tasks USING btree (created_by_id);


--
-- Name: IDX_b1222f1e9bf0d26bee5e6b685c; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX "IDX_b1222f1e9bf0d26bee5e6b685c" ON public.customer_ledger_entries USING btree (customer_id);


--
-- Name: IDX_b2da8647ef82e50376cfc1ae7f; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX "IDX_b2da8647ef82e50376cfc1ae7f" ON public.stock_movements USING btree (created_at);


--
-- Name: IDX_b95a6c6533c439f9a5be221500; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX "IDX_b95a6c6533c439f9a5be221500" ON public.sales_return_items USING btree (return_id);


--
-- Name: IDX_bd2726fd31b35443f2245b93ba; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX "IDX_bd2726fd31b35443f2245b93ba" ON public.audit_logs USING btree (user_id);


--
-- Name: IDX_c119141e4a1671f1cc2d39d2d6; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX "IDX_c119141e4a1671f1cc2d39d2d6" ON public.sales_returns USING btree (sale_id, created_at);


--
-- Name: IDX_c210a330b80232c29c2ad68462; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX "IDX_c210a330b80232c29c2ad68462" ON public.sale_items USING btree (sale_id);


--
-- Name: IDX_c44ac33a05b144dd0d9ddcf932; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX "IDX_c44ac33a05b144dd0d9ddcf932" ON public.products USING btree (sku);


--
-- Name: IDX_c51005b2b06cec7aa17462c54f; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX "IDX_c51005b2b06cec7aa17462c54f" ON public.sales USING btree (customer_id);


--
-- Name: IDX_cc782927d22f953e0b8bf8fe6c; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX "IDX_cc782927d22f953e0b8bf8fe6c" ON public.purchases USING btree (purchase_date);


--
-- Name: IDX_d5fec047f705d5b510c19379b9; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX "IDX_d5fec047f705d5b510c19379b9" ON public.purchases USING btree (supplier_id);


--
-- Name: IDX_dcd8ce2a4a8587ee8a1d6985e8; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX "IDX_dcd8ce2a4a8587ee8a1d6985e8" ON public.customer_payments USING btree (customer_id);


--
-- Name: IDX_e2dd77cb8a46c78d8ea34de039; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX "IDX_e2dd77cb8a46c78d8ea34de039" ON public.users USING btree (email) WHERE (email IS NOT NULL);


--
-- Name: IDX_f2eee14aa1fe3e956fe193c142; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX "IDX_f2eee14aa1fe3e956fe193c142" ON public.customers USING btree (code);


--
-- Name: IDX_fe0bb3f6520ee0469504521e71; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX "IDX_fe0bb3f6520ee0469504521e71" ON public.users USING btree (username);


--
-- Name: IDX_ffa3b94951ab9244d4252d4ad6; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX "IDX_ffa3b94951ab9244d4252d4ad6" ON public.sales_returns USING btree (return_number);


--
-- Name: product_compatibilities FK_0844670835c6ceead96d4aeb5a4; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.product_compatibilities
    ADD CONSTRAINT "FK_0844670835c6ceead96d4aeb5a4" FOREIGN KEY (product_id) REFERENCES public.products(id) ON DELETE CASCADE;


--
-- Name: product_barcodes FK_08e75dc13a9057314738f004496; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.product_barcodes
    ADD CONSTRAINT "FK_08e75dc13a9057314738f004496" FOREIGN KEY (product_id) REFERENCES public.products(id) ON DELETE CASCADE;


--
-- Name: products FK_0b97249dd9e17bbc604a5ba3d07; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.products
    ADD CONSTRAINT "FK_0b97249dd9e17bbc604a5ba3d07" FOREIGN KEY (unit_id) REFERENCES public.units(id);


--
-- Name: role_permissions FK_17022daf3f885f7d35423e9971e; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.role_permissions
    ADD CONSTRAINT "FK_17022daf3f885f7d35423e9971e" FOREIGN KEY (permission_id) REFERENCES public.permissions(id) ON UPDATE CASCADE ON DELETE CASCADE;


--
-- Name: role_permissions FK_178199805b901ccd220ab7740ec; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.role_permissions
    ADD CONSTRAINT "FK_178199805b901ccd220ab7740ec" FOREIGN KEY (role_id) REFERENCES public.roles(id) ON UPDATE CASCADE ON DELETE CASCADE;


--
-- Name: supplier_payments FK_220694212ec38b4aa2fb02ed622; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.supplier_payments
    ADD CONSTRAINT "FK_220694212ec38b4aa2fb02ed622" FOREIGN KEY (supplier_id) REFERENCES public.suppliers(id);


--
-- Name: sales_payments FK_24af23eaffb9f518a79553876c2; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.sales_payments
    ADD CONSTRAINT "FK_24af23eaffb9f518a79553876c2" FOREIGN KEY (sale_id) REFERENCES public.sales(id) ON DELETE CASCADE;


--
-- Name: stock_movements FK_2c1bb05b80ddcc562cd28d826c6; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.stock_movements
    ADD CONSTRAINT "FK_2c1bb05b80ddcc562cd28d826c6" FOREIGN KEY (product_id) REFERENCES public.products(id);


--
-- Name: products FK_2c562e9e4d2704e9ad7a3509fe4; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.products
    ADD CONSTRAINT "FK_2c562e9e4d2704e9ad7a3509fe4" FOREIGN KEY (origin_id) REFERENCES public.origins(id);


--
-- Name: sales_return_items FK_3f57ce6a72ed4a4ba97c0bc38a3; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.sales_return_items
    ADD CONSTRAINT "FK_3f57ce6a72ed4a4ba97c0bc38a3" FOREIGN KEY (sale_item_id) REFERENCES public.sale_items(id);


--
-- Name: purchase_items FK_43694b2fa800ce38d2da9ce74d6; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.purchase_items
    ADD CONSTRAINT "FK_43694b2fa800ce38d2da9ce74d6" FOREIGN KEY (product_id) REFERENCES public.products(id);


--
-- Name: sale_items FK_4ecae62db3f9e9cc9a368d57adb; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.sale_items
    ADD CONSTRAINT "FK_4ecae62db3f9e9cc9a368d57adb" FOREIGN KEY (product_id) REFERENCES public.products(id);


--
-- Name: sales_return_items FK_52d257a582e5aa09971b6edbf4e; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.sales_return_items
    ADD CONSTRAINT "FK_52d257a582e5aa09971b6edbf4e" FOREIGN KEY (product_id) REFERENCES public.products(id);


--
-- Name: products FK_5bc36ce05cc397317480efb18f6; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.products
    ADD CONSTRAINT "FK_5bc36ce05cc397317480efb18f6" FOREIGN KEY (manufacturer_id) REFERENCES public.manufacturers(id);


--
-- Name: purchase_items FK_607211d59b13e705a673a999ab5; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.purchase_items
    ADD CONSTRAINT "FK_607211d59b13e705a673a999ab5" FOREIGN KEY (purchase_id) REFERENCES public.purchases(id) ON DELETE CASCADE;


--
-- Name: sales_returns FK_76ca2b91678e307d4ee95221472; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.sales_returns
    ADD CONSTRAINT "FK_76ca2b91678e307d4ee95221472" FOREIGN KEY (sale_id) REFERENCES public.sales(id);


--
-- Name: supplier_payments FK_7efd178cde6d4d9c71e38b92be9; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.supplier_payments
    ADD CONSTRAINT "FK_7efd178cde6d4d9c71e38b92be9" FOREIGN KEY (purchase_id) REFERENCES public.purchases(id) ON DELETE SET NULL;


--
-- Name: product_part_numbers FK_8105d56e8c214ca1dc86c3afc6b; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.product_part_numbers
    ADD CONSTRAINT "FK_8105d56e8c214ca1dc86c3afc6b" FOREIGN KEY (product_id) REFERENCES public.products(id) ON DELETE CASCADE;


--
-- Name: product_compatibilities FK_9484248bd82b56f0eec85f0ce88; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.product_compatibilities
    ADD CONSTRAINT "FK_9484248bd82b56f0eec85f0ce88" FOREIGN KEY (vehicle_model_id) REFERENCES public.vehicle_models(id);


--
-- Name: supplier_ledger_entries FK_95c3bc76f43e59e43acae474b0b; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.supplier_ledger_entries
    ADD CONSTRAINT "FK_95c3bc76f43e59e43acae474b0b" FOREIGN KEY (supplier_id) REFERENCES public.suppliers(id);


--
-- Name: products FK_9a5f6868c96e0069e699f33e124; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.products
    ADD CONSTRAINT "FK_9a5f6868c96e0069e699f33e124" FOREIGN KEY (category_id) REFERENCES public.product_categories(id);


--
-- Name: users FK_a2cecd1a3531c0b041e29ba46e1; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.users
    ADD CONSTRAINT "FK_a2cecd1a3531c0b041e29ba46e1" FOREIGN KEY (role_id) REFERENCES public.roles(id) ON DELETE RESTRICT;


--
-- Name: customer_ledger_entries FK_b1222f1e9bf0d26bee5e6b685cf; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.customer_ledger_entries
    ADD CONSTRAINT "FK_b1222f1e9bf0d26bee5e6b685cf" FOREIGN KEY (customer_id) REFERENCES public.customers(id);


--
-- Name: vehicle_models FK_b8f74f8091616bbedf5be859e1a; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.vehicle_models
    ADD CONSTRAINT "FK_b8f74f8091616bbedf5be859e1a" FOREIGN KEY (vehicle_brand_id) REFERENCES public.vehicle_brands(id) ON DELETE CASCADE;


--
-- Name: sales_return_items FK_b95a6c6533c439f9a5be2215001; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.sales_return_items
    ADD CONSTRAINT "FK_b95a6c6533c439f9a5be2215001" FOREIGN KEY (return_id) REFERENCES public.sales_returns(id) ON DELETE CASCADE;


--
-- Name: sale_items FK_c210a330b80232c29c2ad68462a; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.sale_items
    ADD CONSTRAINT "FK_c210a330b80232c29c2ad68462a" FOREIGN KEY (sale_id) REFERENCES public.sales(id) ON DELETE CASCADE;


--
-- Name: sales FK_c51005b2b06cec7aa17462c54f5; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.sales
    ADD CONSTRAINT "FK_c51005b2b06cec7aa17462c54f5" FOREIGN KEY (customer_id) REFERENCES public.customers(id);


--
-- Name: purchases FK_d5fec047f705d5b510c19379b95; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.purchases
    ADD CONSTRAINT "FK_d5fec047f705d5b510c19379b95" FOREIGN KEY (supplier_id) REFERENCES public.suppliers(id);


--
-- Name: customer_payments FK_dcd8ce2a4a8587ee8a1d6985e8b; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.customer_payments
    ADD CONSTRAINT "FK_dcd8ce2a4a8587ee8a1d6985e8b" FOREIGN KEY (customer_id) REFERENCES public.customers(id);


--
-- PostgreSQL database dump complete
--

\unrestrict aID4QrotqmDylmeEb4eNn85YWkgcNxX5tTrLcr2yDAZXklkUAzF4H308BV757h0

