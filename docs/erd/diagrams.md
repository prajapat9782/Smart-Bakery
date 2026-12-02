# Smart Bakery AI — ERD diagrams (generated)

> Generated from `schema.sql` by `tools/sql_to_mermaid.py`. Do not edit by hand.

Legend: `||--o{` one-to-many (required parent), `|o--o{` one-to-many (optional parent), `--o|` one-to-one. FKs to `users`, `branches` and `attachments` are omitted from the drawings for readability (they are listed in the column blocks as FK).

Total tables: **82**

## 0. Domain overview (table-level)

```mermaid
erDiagram
    roles ||--o{ role_permissions : ""
    permissions ||--o{ role_permissions : ""
    roles ||--o{ user_roles : ""
    items ||--o{ unit_conversions : ""
    units ||--o{ unit_conversions : ""
    categories ||--o{ items : ""
    units ||--o{ items : ""
    items ||--o{ item_branch_settings : ""
    suppliers ||--o{ item_branch_settings : ""
    categories ||--o{ products : ""
    tax_categories ||--o{ products : ""
    products ||--o{ product_variants : ""
    items ||--o{ product_variants : ""
    units ||--o{ product_variants : ""
    product_variants ||--o{ variant_branch_prices : ""
    product_variants ||--o{ variant_price_history : ""
    ai_recommendations ||--o{ variant_price_history : ""
    items ||--o{ stock_balances : ""
    items ||--o{ inventory_batches : ""
    suppliers ||--o{ inventory_batches : ""
    units ||--o{ inventory_batches : ""
    items ||--o{ inventory_transactions : ""
    inventory_batches ||--o{ inventory_transactions : ""
    items ||--o{ stock_reservations : ""
    inventory_batches ||--o{ stock_reservations : ""
    stock_adjustments ||--o{ stock_adjustment_items : ""
    items ||--o{ stock_adjustment_items : ""
    inventory_batches ||--o{ stock_adjustment_items : ""
    units ||--o{ stock_adjustment_items : ""
    inventory_transactions ||--o{ stock_adjustment_items : ""
    categories ||--o{ stock_counts : ""
    stock_counts ||--o{ stock_count_items : ""
    items ||--o{ stock_count_items : ""
    inventory_batches ||--o{ stock_count_items : ""
    inventory_transactions ||--o{ stock_count_items : ""
    items ||--o{ wastage_records : ""
    inventory_batches ||--o{ wastage_records : ""
    units ||--o{ wastage_records : ""
    inventory_transactions ||--o{ wastage_records : ""
    stock_transfers ||--o{ stock_transfer_items : ""
    items ||--o{ stock_transfer_items : ""
    inventory_batches ||--o{ stock_transfer_items : ""
    suppliers ||--o{ supplier_items : ""
    items ||--o{ supplier_items : ""
    units ||--o{ supplier_items : ""
    tax_categories ||--o{ supplier_items : ""
    suppliers ||--o{ supplier_price_history : ""
    items ||--o{ supplier_price_history : ""
    units ||--o{ supplier_price_history : ""
    ai_recommendations ||--o{ purchase_requisitions : ""
    purchase_requisitions ||--o{ purchase_requisition_items : ""
    items ||--o{ purchase_requisition_items : ""
    suppliers ||--o{ purchase_requisition_items : ""
    units ||--o{ purchase_requisition_items : ""
    suppliers ||--o{ purchase_orders : ""
    purchase_requisitions ||--o{ purchase_orders : ""
    purchase_orders ||--o{ purchase_order_items : ""
    items ||--o{ purchase_order_items : ""
    units ||--o{ purchase_order_items : ""
    suppliers ||--o{ goods_received_notes : ""
    purchase_orders ||--o{ goods_received_notes : ""
    goods_received_notes ||--o{ grn_items : ""
    purchase_order_items ||--o{ grn_items : ""
    items ||--o{ grn_items : ""
    units ||--o{ grn_items : ""
    inventory_batches ||--o{ grn_items : ""
    suppliers ||--o{ purchase_returns : ""
    goods_received_notes ||--o{ purchase_returns : ""
    purchase_returns ||--o{ purchase_return_items : ""
    grn_items ||--o{ purchase_return_items : ""
    items ||--o{ purchase_return_items : ""
    inventory_batches ||--o{ purchase_return_items : ""
    inventory_transactions ||--o{ purchase_return_items : ""
    suppliers ||--o{ supplier_payments : ""
    payment_accounts ||--o{ supplier_payments : ""
    supplier_payments ||--o{ supplier_payment_allocations : ""
    goods_received_notes ||--o{ supplier_payment_allocations : ""
    purchase_returns ||--o{ supplier_payment_allocations : ""
    items ||--o{ recipes : ""
    product_variants ||--o{ recipes : ""
    recipe_versions ||--o{ recipes : ""
    recipes ||--o{ recipe_versions : ""
    units ||--o{ recipe_versions : ""
    recipe_versions ||--o{ recipe_ingredients : ""
    items ||--o{ recipe_ingredients : ""
    units ||--o{ recipe_ingredients : ""
    recipe_versions ||--o{ production_orders : ""
    items ||--o{ production_orders : ""
    units ||--o{ production_orders : ""
    ai_recommendations ||--o{ production_orders : ""
    custom_orders ||--o{ production_orders : ""
    production_orders ||--o{ production_batches : ""
    production_batches ||--o{ production_consumptions : ""
    items ||--o{ production_consumptions : ""
    inventory_batches ||--o{ production_consumptions : ""
    units ||--o{ production_consumptions : ""
    inventory_transactions ||--o{ production_consumptions : ""
    production_batches ||--o{ production_outputs : ""
    items ||--o{ production_outputs : ""
    product_variants ||--o{ production_outputs : ""
    inventory_batches ||--o{ production_outputs : ""
    units ||--o{ production_outputs : ""
    inventory_transactions ||--o{ production_outputs : ""
    cash_sessions ||--o{ cash_movements : ""
    expenses ||--o{ cash_movements : ""
    customers ||--o{ sales : ""
    cash_sessions ||--o{ sales : ""
    custom_orders ||--o{ sales : ""
    sales ||--o{ sale_items : ""
    product_variants ||--o{ sale_items : ""
    units ||--o{ sale_items : ""
    recipe_versions ||--o{ sale_items : ""
    sale_items ||--o{ sale_item_allocations : ""
    items ||--o{ sale_item_allocations : ""
    inventory_batches ||--o{ sale_item_allocations : ""
    inventory_transactions ||--o{ sale_item_allocations : ""
    sales ||--o{ payments : ""
    custom_orders ||--o{ payments : ""
    customers ||--o{ payments : ""
    cash_sessions ||--o{ payments : ""
    payment_accounts ||--o{ payments : ""
    refunds ||--o{ payments : ""
    sales ||--o{ refunds : ""
    cash_sessions ||--o{ refunds : ""
    refunds ||--o{ refund_items : ""
    sale_items ||--o{ refund_items : ""
    inventory_transactions ||--o{ refund_items : ""
    wastage_records ||--o{ refund_items : ""
    customers ||--o{ custom_orders : ""
    product_variants ||--o{ custom_orders : ""
    sales ||--o{ custom_orders : ""
    customers ||--o{ customer_transactions : ""
    customers ||--o{ loyalty_transactions : ""
    sales ||--o{ loyalty_transactions : ""
    customers ||--o{ customer_feedback : ""
    sales ||--o{ customer_feedback : ""
    product_variants ||--o{ customer_feedback : ""
    categories ||--o{ expenses : ""
    suppliers ||--o{ expenses : ""
    payment_accounts ||--o{ expenses : ""
    product_variants ||--o{ daily_item_sales : ""
    forecast_runs ||--o{ demand_forecasts : ""
    product_variants ||--o{ demand_forecasts : ""
    items ||--o{ demand_forecasts : ""
    ai_prediction_logs ||--o{ ai_recommendations : ""
    ai_recommendations ||--o{ ai_recommendation_events : ""
    ai_recommendations ||--o{ ai_feedback : ""
    ai_chat_messages ||--o{ ai_feedback : ""
    ai_chat_sessions ||--o{ ai_chat_messages : ""
    ai_chat_messages ||--o{ ai_tool_invocations : ""
    daily_closings ||--o{ ai_daily_summaries : ""
```

## 1. Organisation, identity & access

Tables: `branches`, `users`, `roles`, `permissions`, `role_permissions`, `user_roles`, `auth_sessions`, `settings`, `document_sequences`, `idempotency_keys`, `attachments`, `audit_logs`

```mermaid
erDiagram
    branches {
        uuid id PK
        string code UK
        string name
        string legal_name "nullable"
        string gstin "nullable"
        char state_code "nullable"
        text address "nullable"
        string phone "nullable"
        string email "nullable"
        string timezone
        char currency
        time business_day_cutoff
        bool is_active
        datetime created_at
        datetime updated_at
        datetime deleted_at "nullable"
    }
    users {
        uuid id PK
        string name
        string email UK "nullable"
        string phone UK "nullable"
        string password_hash
        string pos_pin_hash "nullable"
        bool is_active
        bool must_change_password
        int failed_login_count
        datetime locked_until "nullable"
        datetime last_login_at "nullable"
        uuid default_branch_id FK "nullable"
        datetime created_at
        datetime updated_at
        datetime deleted_at "nullable"
    }
    roles {
        uuid id PK
        string code UK
        string name
        string description "nullable"
        bool is_system
        datetime created_at
        datetime updated_at
    }
    permissions {
        uuid id PK
        string code UK
        string module
        string action
        string description "nullable"
    }
    role_permissions {
        uuid role_id PK,FK
        uuid permission_id PK,FK
    }
    user_roles {
        uuid id PK
        uuid user_id FK
        uuid role_id FK
        uuid branch_id FK "nullable"
        datetime created_at
        uuid created_by "nullable"
    }
    auth_sessions {
        uuid id PK
        uuid user_id FK
        char refresh_token_hash UK
        uuid family_id
        string user_agent "nullable"
        string ip_address "nullable"
        datetime expires_at
        datetime revoked_at "nullable"
        datetime created_at
    }
    settings {
        uuid id PK
        uuid branch_id FK "nullable"
        string setting_key
        json value
        uuid updated_by FK "nullable"
        datetime updated_at
    }
    document_sequences {
        uuid id PK
        uuid branch_id FK
        enum doc_type "nullable"
        string prefix
        string fiscal_year
        bigint next_number
        int padding
        datetime updated_at
    }
    idempotency_keys {
        uuid id PK
        string idem_key
        uuid user_id FK
        string method
        string path
        char request_hash
        enum status
        int response_code "nullable"
        json response_body "nullable"
        datetime created_at
        datetime expires_at
    }
    attachments {
        uuid id PK
        uuid branch_id FK "nullable"
        string storage_key
        string file_name
        string mime_type
        bigint size_bytes
        char checksum_sha256 "nullable"
        enum scan_status
        uuid uploaded_by FK
        datetime created_at
    }
    audit_logs {
        uuid id PK
        uuid branch_id FK "nullable"
        uuid user_id FK "nullable"
        enum actor_type
        string action
        string entity_type
        uuid entity_id "nullable"
        json before_data "nullable"
        json after_data "nullable"
        string reason "nullable"
        string ip_address "nullable"
        string request_id "nullable"
        datetime created_at
    }
    permissions ||--o{ role_permissions : "permission_id"
    roles ||--o{ role_permissions : "role_id"
    roles ||--o{ user_roles : "role_id"
```

## 2. Catalog: units, tax, categories, items, products

Tables: `units`, `unit_conversions`, `tax_categories`, `categories`, `items`, `item_branch_settings`, `products`, `product_variants`, `variant_branch_prices`, `variant_price_history`

```mermaid
erDiagram
    units {
        uuid id PK
        string code UK
        string name
        string symbol
        enum unit_type
        bool is_base
    }
    unit_conversions {
        uuid id PK
        uuid item_id FK "nullable"
        uuid from_unit_id FK
        uuid to_unit_id FK
        decimal factor
    }
    tax_categories {
        uuid id PK
        string name
        string hsn_sac_code "nullable"
        decimal rate_percent
        decimal cess_percent
        bool is_active
        date effective_from
        date effective_to "nullable"
        datetime created_at
    }
    categories {
        uuid id PK
        uuid parent_id FK "nullable"
        enum scope
        string name
        string slug
        int sort_order
        uuid image_attachment_id FK "nullable"
        bool is_active
        datetime created_at
        datetime updated_at
        datetime deleted_at "nullable"
    }
    items {
        uuid id PK
        enum item_type
        uuid category_id FK "nullable"
        string name
        string sku UK
        string barcode UK "nullable"
        uuid base_unit_id FK
        bool is_batch_tracked
        bool is_perishable
        int default_shelf_life_value "nullable"
        enum default_shelf_life_unit "nullable"
        int expiry_warning_days "nullable"
        int expiry_critical_days "nullable"
        json storage_conditions "nullable"
        bool is_active
        datetime created_at
        datetime updated_at
        datetime deleted_at "nullable"
    }
    item_branch_settings {
        uuid id PK
        uuid item_id FK
        uuid branch_id FK
        decimal min_stock
        decimal max_stock "nullable"
        decimal reorder_point "nullable"
        decimal safety_stock
        int lead_time_days "nullable"
        uuid preferred_supplier_id FK "nullable"
        bool is_stocked
        datetime updated_at
    }
    products {
        uuid id PK
        uuid category_id FK
        string name
        text description "nullable"
        uuid image_attachment_id FK "nullable"
        enum product_type
        enum inventory_policy
        uuid tax_category_id FK
        bool price_includes_tax
        bool is_sellable
        bool allow_custom_order
        bool is_active
        datetime created_at
        datetime updated_at
        datetime deleted_at "nullable"
    }
    product_variants {
        uuid id PK
        uuid product_id FK
        uuid item_id FK "nullable"
        string name
        string sku UK
        string barcode UK "nullable"
        decimal selling_price
        decimal mrp "nullable"
        decimal base_quantity
        uuid base_unit_id FK
        bool is_weight_based
        decimal min_display_stock
        int sort_order
        bool is_active
        int version
        datetime created_at
        datetime updated_at
        datetime deleted_at "nullable"
    }
    variant_branch_prices {
        uuid id PK
        uuid product_variant_id FK
        uuid branch_id FK
        decimal selling_price
        bool is_available
        datetime updated_at
    }
    variant_price_history {
        uuid id PK
        uuid product_variant_id FK
        uuid branch_id FK "nullable"
        decimal old_price "nullable"
        decimal new_price
        string reason "nullable"
        uuid ai_recommendation_id FK "nullable"
        uuid changed_by FK
        datetime effective_from
        datetime created_at
    }
    ai_recommendations {
        uuid id PK "see ai domain"
    }
    suppliers {
        uuid id PK "see purchase domain"
    }
    ai_recommendations |o--o{ variant_price_history : "ai_recommendation_id"
    categories |o--o{ categories : "parent_id"
    categories |o--o{ items : "category_id"
    categories ||--o{ products : "category_id"
    items |o--o{ product_variants : "item_id"
    items |o--o{ unit_conversions : "item_id"
    items ||--o{ item_branch_settings : "item_id"
    product_variants ||--o{ variant_branch_prices : "product_variant_id"
    product_variants ||--o{ variant_price_history : "product_variant_id"
    products ||--o{ product_variants : "product_id"
    suppliers |o--o{ item_branch_settings : "preferred_supplier_id"
    tax_categories ||--o{ products : "tax_category_id"
    units ||--o{ items : "base_unit_id"
    units ||--o{ product_variants : "base_unit_id"
    units ||--o{ unit_conversions : "from_unit_id"
    units ||--o{ unit_conversions : "to_unit_id"
```

## 3. Inventory, expiry & wastage

Tables: `stock_balances`, `inventory_batches`, `inventory_transactions`, `stock_reservations`, `stock_adjustments`, `stock_adjustment_items`, `stock_counts`, `stock_count_items`, `wastage_records`, `stock_transfers`, `stock_transfer_items`

```mermaid
erDiagram
    stock_balances {
        uuid id PK
        uuid branch_id FK
        uuid item_id FK
        decimal on_hand_qty
        decimal available_qty
        decimal reserved_qty
        decimal quarantined_qty
        decimal expired_qty
        decimal avg_unit_cost
        decimal last_unit_cost "nullable"
        decimal stock_value
        datetime last_movement_at "nullable"
        int version
        datetime updated_at
    }
    inventory_batches {
        uuid id PK
        uuid branch_id FK
        uuid item_id FK
        string batch_number
        enum source_type
        uuid source_id "nullable"
        uuid supplier_id FK "nullable"
        decimal received_qty
        decimal remaining_qty
        decimal reserved_qty
        uuid unit_id FK
        decimal unit_cost
        datetime received_at
        date manufacturing_date "nullable"
        date expiry_date "nullable"
        datetime expiry_at "nullable"
        enum status
        string quarantine_reason "nullable"
        int version
        datetime created_at
        datetime updated_at
    }
    inventory_transactions {
        uuid id PK
        uuid branch_id FK
        uuid item_id FK
        uuid batch_id FK
        enum transaction_type "nullable"
        decimal quantity_in
        decimal quantity_out
        decimal unit_cost
        decimal total_cost
        decimal balance_after
        string reference_type
        uuid reference_id
        uuid reference_line_id "nullable"
        uuid reversal_of_id FK "nullable"
        string reason "nullable"
        date business_date
        uuid created_by FK "nullable"
        datetime created_at
    }
    stock_reservations {
        uuid id PK
        uuid branch_id FK
        uuid item_id FK
        uuid batch_id FK "nullable"
        decimal quantity
        decimal consumed_qty
        enum reference_type
        uuid reference_id
        enum status
        datetime expires_at "nullable"
        uuid created_by FK
        datetime created_at
        datetime updated_at
    }
    stock_adjustments {
        uuid id PK
        uuid branch_id FK
        string adjustment_number
        enum reason_code
        string notes "nullable"
        enum status
        decimal total_value
        uuid created_by FK
        uuid approved_by FK "nullable"
        datetime approved_at "nullable"
        datetime posted_at "nullable"
        datetime created_at
        datetime updated_at
    }
    stock_adjustment_items {
        uuid id PK
        uuid stock_adjustment_id FK
        uuid item_id FK
        uuid batch_id FK "nullable"
        enum direction
        decimal quantity
        uuid unit_id FK
        decimal unit_cost "nullable"
        date expiry_date "nullable"
        uuid inventory_transaction_id FK "nullable"
    }
    stock_counts {
        uuid id PK
        uuid branch_id FK
        string count_number
        enum scope
        uuid category_id FK "nullable"
        enum status
        uuid started_by FK
        datetime started_at
        uuid approved_by FK "nullable"
        datetime posted_at "nullable"
        decimal variance_value "nullable"
    }
    stock_count_items {
        uuid id PK
        uuid stock_count_id FK
        uuid item_id FK
        uuid batch_id FK "nullable"
        decimal system_qty
        decimal counted_qty "nullable"
        decimal variance_qty "nullable"
        decimal unit_cost
        uuid inventory_transaction_id FK "nullable"
        uuid counted_by FK "nullable"
    }
    wastage_records {
        uuid id PK
        uuid branch_id FK
        uuid item_id FK
        uuid batch_id FK
        decimal quantity
        uuid unit_id FK
        decimal unit_cost
        decimal total_cost
        enum reason "nullable"
        enum stage
        string notes "nullable"
        string reference_type "nullable"
        uuid reference_id "nullable"
        date wastage_date
        enum status
        uuid recorded_by FK
        uuid approved_by FK "nullable"
        uuid inventory_transaction_id FK "nullable"
        uuid attachment_id FK "nullable"
        datetime created_at
    }
    stock_transfers {
        uuid id PK
        string transfer_number
        uuid from_branch_id FK
        uuid to_branch_id FK
        enum status
        uuid created_by FK
        uuid approved_by FK "nullable"
        datetime dispatched_at "nullable"
        uuid received_by FK "nullable"
        datetime received_at "nullable"
        datetime created_at
    }
    stock_transfer_items {
        uuid id PK
        uuid stock_transfer_id FK
        uuid item_id FK
        uuid source_batch_id FK
        uuid destination_batch_id FK "nullable"
        decimal quantity
        decimal received_qty "nullable"
        decimal unit_cost
    }
    categories {
        uuid id PK "see catalog domain"
    }
    items {
        uuid id PK "see catalog domain"
    }
    suppliers {
        uuid id PK "see purchase domain"
    }
    units {
        uuid id PK "see catalog domain"
    }
    categories |o--o{ stock_counts : "category_id"
    inventory_batches |o--o{ stock_adjustment_items : "batch_id"
    inventory_batches |o--o{ stock_count_items : "batch_id"
    inventory_batches |o--o{ stock_reservations : "batch_id"
    inventory_batches |o--o{ stock_transfer_items : "destination_batch_id"
    inventory_batches ||--o{ inventory_transactions : "batch_id"
    inventory_batches ||--o{ stock_transfer_items : "source_batch_id"
    inventory_batches ||--o{ wastage_records : "batch_id"
    inventory_transactions |o--o{ inventory_transactions : "reversal_of_id"
    inventory_transactions |o--o{ stock_adjustment_items : "inventory_transaction_id"
    inventory_transactions |o--o{ stock_count_items : "inventory_transaction_id"
    inventory_transactions |o--o{ wastage_records : "inventory_transaction_id"
    items ||--o{ inventory_batches : "item_id"
    items ||--o{ inventory_transactions : "item_id"
    items ||--o{ stock_adjustment_items : "item_id"
    items ||--o{ stock_balances : "item_id"
    items ||--o{ stock_count_items : "item_id"
    items ||--o{ stock_reservations : "item_id"
    items ||--o{ stock_transfer_items : "item_id"
    items ||--o{ wastage_records : "item_id"
    stock_adjustments ||--o{ stock_adjustment_items : "stock_adjustment_id"
    stock_counts ||--o{ stock_count_items : "stock_count_id"
    stock_transfers ||--o{ stock_transfer_items : "stock_transfer_id"
    suppliers |o--o{ inventory_batches : "supplier_id"
    units ||--o{ inventory_batches : "unit_id"
    units ||--o{ stock_adjustment_items : "unit_id"
    units ||--o{ wastage_records : "unit_id"
```

## 4. Suppliers & purchasing

Tables: `suppliers`, `supplier_items`, `supplier_price_history`, `purchase_requisitions`, `purchase_requisition_items`, `purchase_orders`, `purchase_order_items`, `goods_received_notes`, `grn_items`, `purchase_returns`, `purchase_return_items`, `supplier_payments`, `supplier_payment_allocations`

```mermaid
erDiagram
    suppliers {
        uuid id PK
        string code UK
        string name
        string contact_person "nullable"
        string phone "nullable"
        string email "nullable"
        string gstin "nullable"
        string pan "nullable"
        text address "nullable"
        char state_code "nullable"
        int payment_terms_days
        int default_lead_time_days
        json bank_details "nullable"
        decimal rating "nullable"
        text notes "nullable"
        bool is_active
        datetime created_at
        datetime updated_at
        datetime deleted_at "nullable"
    }
    supplier_items {
        uuid id PK
        uuid supplier_id FK
        uuid item_id FK
        string supplier_sku "nullable"
        uuid purchase_unit_id FK
        decimal pack_size
        decimal moq
        decimal current_price "nullable"
        uuid tax_category_id FK "nullable"
        int lead_time_days "nullable"
        bool is_preferred
        bool is_active
        datetime updated_at
    }
    supplier_price_history {
        uuid id PK
        uuid supplier_id FK
        uuid item_id FK
        uuid unit_id FK
        decimal price
        decimal price_per_base_unit
        enum source
        uuid source_id "nullable"
        date effective_date
        datetime created_at
    }
    purchase_requisitions {
        uuid id PK
        uuid branch_id FK
        string requisition_number
        enum source
        uuid ai_recommendation_id FK "nullable"
        enum status
        date needed_by "nullable"
        string notes "nullable"
        uuid requested_by FK
        uuid reviewed_by FK "nullable"
        datetime reviewed_at "nullable"
        datetime created_at
        datetime updated_at
    }
    purchase_requisition_items {
        uuid id PK
        uuid purchase_requisition_id FK
        uuid item_id FK
        uuid suggested_supplier_id FK "nullable"
        decimal quantity
        uuid unit_id FK
        decimal estimated_unit_price "nullable"
        json calculation "nullable"
    }
    purchase_orders {
        uuid id PK
        uuid branch_id FK
        uuid supplier_id FK
        string po_number
        uuid purchase_requisition_id FK "nullable"
        date order_date
        date expected_date "nullable"
        enum status
        decimal subtotal
        decimal discount_amount
        decimal tax_amount
        decimal other_charges
        decimal grand_total
        string notes "nullable"
        uuid created_by FK
        uuid approved_by FK "nullable"
        datetime approved_at "nullable"
        uuid cancelled_by FK "nullable"
        string cancel_reason "nullable"
        int version
        datetime created_at
        datetime updated_at
    }
    purchase_order_items {
        uuid id PK
        uuid purchase_order_id FK
        uuid item_id FK
        decimal quantity
        uuid unit_id FK
        decimal base_quantity
        decimal unit_price
        decimal discount_amount
        decimal tax_rate
        decimal tax_amount
        decimal line_total
        decimal received_quantity
        decimal rejected_quantity
    }
    goods_received_notes {
        uuid id PK
        uuid branch_id FK
        uuid supplier_id FK
        uuid purchase_order_id FK "nullable"
        string grn_number
        datetime received_date
        string supplier_invoice_number "nullable"
        date supplier_invoice_date "nullable"
        uuid invoice_attachment_id FK "nullable"
        decimal subtotal
        decimal tax_amount
        decimal other_charges
        decimal grand_total
        decimal paid_amount
        enum payment_status
        date due_date "nullable"
        enum status
        uuid received_by FK
        datetime posted_at "nullable"
        string notes "nullable"
        datetime created_at
        datetime updated_at
    }
    grn_items {
        uuid id PK
        uuid grn_id FK
        uuid purchase_order_item_id FK "nullable"
        uuid item_id FK
        decimal received_quantity
        decimal accepted_quantity
        decimal rejected_quantity
        string rejection_reason "nullable"
        uuid unit_id FK
        decimal base_accepted_quantity
        decimal unit_price
        decimal tax_rate
        decimal tax_amount
        decimal line_total
        decimal unit_cost
        string batch_number
        date manufacturing_date "nullable"
        date expiry_date "nullable"
        uuid inventory_batch_id FK "nullable"
    }
    purchase_returns {
        uuid id PK
        uuid branch_id FK
        uuid supplier_id FK
        uuid grn_id FK "nullable"
        string return_number
        date return_date
        string reason
        decimal total_amount
        enum settlement
        enum status
        uuid created_by FK
        uuid approved_by FK "nullable"
        datetime created_at
    }
    purchase_return_items {
        uuid id PK
        uuid purchase_return_id FK
        uuid grn_item_id FK "nullable"
        uuid item_id FK
        uuid batch_id FK
        decimal quantity
        decimal unit_cost
        decimal line_total
        uuid inventory_transaction_id FK "nullable"
    }
    supplier_payments {
        uuid id PK
        uuid branch_id FK
        uuid supplier_id FK
        string payment_number
        date payment_date
        decimal amount
        enum payment_method
        uuid payment_account_id FK
        string reference_number "nullable"
        enum status
        string notes "nullable"
        uuid created_by FK
        uuid voided_by FK "nullable"
        string void_reason "nullable"
        datetime created_at
    }
    supplier_payment_allocations {
        uuid id PK
        uuid supplier_payment_id FK
        uuid grn_id FK "nullable"
        uuid purchase_return_id FK "nullable"
        decimal amount
    }
    ai_recommendations {
        uuid id PK "see ai domain"
    }
    inventory_batches {
        uuid id PK "see inventory domain"
    }
    inventory_transactions {
        uuid id PK "see inventory domain"
    }
    items {
        uuid id PK "see catalog domain"
    }
    payment_accounts {
        uuid id PK "see sales domain"
    }
    tax_categories {
        uuid id PK "see catalog domain"
    }
    units {
        uuid id PK "see catalog domain"
    }
    ai_recommendations |o--o{ purchase_requisitions : "ai_recommendation_id"
    goods_received_notes |o--o{ purchase_returns : "grn_id"
    goods_received_notes |o--o{ supplier_payment_allocations : "grn_id"
    goods_received_notes ||--o{ grn_items : "grn_id"
    grn_items |o--o{ purchase_return_items : "grn_item_id"
    inventory_batches |o--o{ grn_items : "inventory_batch_id"
    inventory_batches ||--o{ purchase_return_items : "batch_id"
    inventory_transactions |o--o{ purchase_return_items : "inventory_transaction_id"
    items ||--o{ grn_items : "item_id"
    items ||--o{ purchase_order_items : "item_id"
    items ||--o{ purchase_requisition_items : "item_id"
    items ||--o{ purchase_return_items : "item_id"
    items ||--o{ supplier_items : "item_id"
    items ||--o{ supplier_price_history : "item_id"
    payment_accounts ||--o{ supplier_payments : "payment_account_id"
    purchase_order_items |o--o{ grn_items : "purchase_order_item_id"
    purchase_orders |o--o{ goods_received_notes : "purchase_order_id"
    purchase_orders ||--o{ purchase_order_items : "purchase_order_id"
    purchase_requisitions |o--o{ purchase_orders : "purchase_requisition_id"
    purchase_requisitions ||--o{ purchase_requisition_items : "purchase_requisition_id"
    purchase_returns |o--o{ supplier_payment_allocations : "purchase_return_id"
    purchase_returns ||--o{ purchase_return_items : "purchase_return_id"
    supplier_payments ||--o{ supplier_payment_allocations : "supplier_payment_id"
    suppliers |o--o{ purchase_requisition_items : "suggested_supplier_id"
    suppliers ||--o{ goods_received_notes : "supplier_id"
    suppliers ||--o{ purchase_orders : "supplier_id"
    suppliers ||--o{ purchase_returns : "supplier_id"
    suppliers ||--o{ supplier_items : "supplier_id"
    suppliers ||--o{ supplier_payments : "supplier_id"
    suppliers ||--o{ supplier_price_history : "supplier_id"
    tax_categories |o--o{ supplier_items : "tax_category_id"
    units ||--o{ grn_items : "unit_id"
    units ||--o{ purchase_order_items : "unit_id"
    units ||--o{ purchase_requisition_items : "unit_id"
    units ||--o{ supplier_items : "purchase_unit_id"
    units ||--o{ supplier_price_history : "unit_id"
```

## 5. Recipes & production

Tables: `recipes`, `recipe_versions`, `recipe_ingredients`, `production_orders`, `production_batches`, `production_consumptions`, `production_outputs`

```mermaid
erDiagram
    recipes {
        uuid id PK
        uuid output_item_id FK,UK
        uuid product_variant_id FK,UK "nullable"
        string name
        enum recipe_kind
        uuid current_version_id FK "nullable"
        bool is_active
        datetime created_at
        datetime updated_at
        datetime deleted_at "nullable"
    }
    recipe_versions {
        uuid id PK
        uuid recipe_id FK
        int version_number
        enum status
        decimal expected_yield
        uuid yield_unit_id FK
        decimal standard_loss_percent
        text preparation_instructions "nullable"
        int prep_time_minutes "nullable"
        decimal labour_cost_per_batch
        decimal overhead_cost_per_batch
        decimal standard_cost_snapshot "nullable"
        datetime effective_from "nullable"
        datetime effective_to "nullable"
        string change_note "nullable"
        uuid created_by FK
        uuid approved_by FK "nullable"
        datetime created_at
    }
    recipe_ingredients {
        uuid id PK
        uuid recipe_version_id FK
        uuid item_id FK
        decimal quantity
        uuid unit_id FK
        decimal expected_wastage_percent
        bool is_optional
        int sort_order
        string notes "nullable"
    }
    production_orders {
        uuid id PK
        uuid branch_id FK
        string order_number
        uuid recipe_version_id FK
        uuid output_item_id FK
        decimal planned_quantity
        uuid unit_id FK
        date planned_date
        string shift "nullable"
        enum source
        uuid ai_recommendation_id FK "nullable"
        uuid custom_order_id FK "nullable"
        enum status
        json availability_check "nullable"
        string notes "nullable"
        uuid created_by FK
        uuid approved_by FK "nullable"
        datetime approved_at "nullable"
        int version
        datetime created_at
        datetime updated_at
    }
    production_batches {
        uuid id PK
        uuid branch_id FK
        uuid production_order_id FK
        string batch_number
        decimal planned_quantity
        decimal actual_quantity "nullable"
        decimal rejected_quantity
        datetime started_at "nullable"
        datetime completed_at "nullable"
        date production_date
        date expiry_date "nullable"
        datetime expiry_at "nullable"
        decimal material_cost
        decimal labour_cost
        decimal packaging_cost
        decimal overhead_cost
        decimal actual_cost
        decimal unit_cost "nullable"
        decimal yield_variance_percent "nullable"
        enum status
        uuid started_by FK "nullable"
        uuid completed_by FK "nullable"
        string notes "nullable"
        int version
        datetime created_at
        datetime updated_at
    }
    production_consumptions {
        uuid id PK
        uuid production_batch_id FK
        uuid item_id FK
        uuid inventory_batch_id FK
        decimal planned_quantity
        decimal actual_quantity
        uuid unit_id FK
        decimal unit_cost
        decimal total_cost
        uuid inventory_transaction_id FK
        datetime created_at
    }
    production_outputs {
        uuid id PK
        uuid production_batch_id FK
        uuid item_id FK
        uuid product_variant_id FK "nullable"
        uuid inventory_batch_id FK
        decimal quantity
        uuid unit_id FK
        decimal unit_cost
        bool is_by_product
        uuid inventory_transaction_id FK
        datetime created_at
    }
    ai_recommendations {
        uuid id PK "see ai domain"
    }
    custom_orders {
        uuid id PK "see sales domain"
    }
    inventory_batches {
        uuid id PK "see inventory domain"
    }
    inventory_transactions {
        uuid id PK "see inventory domain"
    }
    items {
        uuid id PK "see catalog domain"
    }
    product_variants {
        uuid id PK "see catalog domain"
    }
    units {
        uuid id PK "see catalog domain"
    }
    ai_recommendations |o--o{ production_orders : "ai_recommendation_id"
    custom_orders |o--o{ production_orders : "custom_order_id"
    inventory_batches ||--o{ production_consumptions : "inventory_batch_id"
    inventory_batches ||--o{ production_outputs : "inventory_batch_id"
    inventory_transactions ||--o{ production_consumptions : "inventory_transaction_id"
    inventory_transactions ||--o{ production_outputs : "inventory_transaction_id"
    items ||--o{ production_consumptions : "item_id"
    items ||--o{ production_orders : "output_item_id"
    items ||--o{ production_outputs : "item_id"
    items ||--o{ recipe_ingredients : "item_id"
    items ||--o| recipes : "output_item_id"
    product_variants |o--o{ production_outputs : "product_variant_id"
    product_variants |o--o| recipes : "product_variant_id"
    production_batches ||--o{ production_consumptions : "production_batch_id"
    production_batches ||--o{ production_outputs : "production_batch_id"
    production_orders ||--o{ production_batches : "production_order_id"
    recipe_versions |o--o{ recipes : "current_version_id"
    recipe_versions ||--o{ production_orders : "recipe_version_id"
    recipe_versions ||--o{ recipe_ingredients : "recipe_version_id"
    recipes ||--o{ recipe_versions : "recipe_id"
    units ||--o{ production_consumptions : "unit_id"
    units ||--o{ production_orders : "unit_id"
    units ||--o{ production_outputs : "unit_id"
    units ||--o{ recipe_ingredients : "unit_id"
    units ||--o{ recipe_versions : "yield_unit_id"
```

## 6. Customers, POS & sales

Tables: `customers`, `payment_accounts`, `cash_sessions`, `cash_movements`, `sales`, `sale_items`, `sale_item_allocations`, `payments`, `refunds`, `refund_items`, `custom_orders`, `customer_transactions`, `loyalty_transactions`, `customer_feedback`

```mermaid
erDiagram
    customers {
        uuid id PK
        string code UK "nullable"
        string name
        string phone UK "nullable"
        string email "nullable"
        string gstin "nullable"
        text billing_address "nullable"
        date birthday "nullable"
        date anniversary "nullable"
        bool allow_credit
        decimal credit_limit
        decimal outstanding_balance
        int loyalty_points
        decimal lifetime_spend
        int visit_count
        datetime first_purchase_at "nullable"
        datetime last_purchase_at "nullable"
        string segment "nullable"
        bool marketing_consent
        datetime consent_updated_at "nullable"
        text notes "nullable"
        uuid home_branch_id FK "nullable"
        datetime created_at
        datetime updated_at
        datetime deleted_at "nullable"
    }
    payment_accounts {
        uuid id PK
        uuid branch_id FK
        string name
        enum account_type
        json account_details "nullable"
        decimal opening_balance
        bool is_active
        datetime created_at
    }
    cash_sessions {
        uuid id PK
        uuid branch_id FK
        string register_code
        uuid opened_by FK
        datetime opened_at
        decimal opening_cash
        uuid closed_by FK "nullable"
        datetime closed_at "nullable"
        decimal expected_cash "nullable"
        decimal counted_cash "nullable"
        decimal cash_variance "nullable"
        json denomination_count "nullable"
        json totals_snapshot "nullable"
        enum status
        date business_date
        string notes "nullable"
        string open_register_lock UK "nullable"
    }
    cash_movements {
        uuid id PK
        uuid cash_session_id FK
        enum movement_type
        decimal amount
        string reason
        uuid expense_id FK "nullable"
        uuid created_by FK
        datetime created_at
    }
    sales {
        uuid id PK
        uuid branch_id FK
        string invoice_number "nullable"
        enum channel
        uuid customer_id FK "nullable"
        uuid cash_session_id FK "nullable"
        uuid custom_order_id FK "nullable"
        enum status
        enum payment_status
        datetime sale_date
        date business_date
        char place_of_supply "nullable"
        decimal subtotal
        decimal item_discount_total
        decimal bill_discount_amount
        string bill_discount_reason "nullable"
        decimal taxable_amount
        decimal cgst_amount
        decimal sgst_amount
        decimal igst_amount
        decimal cess_amount
        decimal tax_amount
        decimal round_off
        decimal grand_total
        decimal paid_amount
        decimal due_amount
        decimal refunded_amount
        decimal cost_total "nullable"
        int loyalty_points_earned
        int loyalty_points_redeemed
        string notes "nullable"
        uuid created_by FK
        datetime completed_at "nullable"
        uuid cancelled_by FK "nullable"
        datetime cancelled_at "nullable"
        string cancel_reason "nullable"
        int version
        datetime created_at
        datetime updated_at
    }
    sale_items {
        uuid id PK
        uuid sale_id FK
        int line_no
        uuid product_variant_id FK
        string product_name
        string variant_name
        string hsn_sac_code "nullable"
        decimal quantity
        uuid unit_id FK
        decimal unit_price
        bool price_includes_tax
        decimal discount_amount
        decimal taxable_amount
        decimal tax_rate
        decimal cgst_amount
        decimal sgst_amount
        decimal igst_amount
        decimal cess_amount
        decimal tax_amount
        decimal line_total
        decimal unit_cost_snapshot "nullable"
        decimal cost_total "nullable"
        uuid recipe_version_id FK "nullable"
        decimal refunded_quantity
        json custom_attributes "nullable"
    }
    sale_item_allocations {
        uuid id PK
        uuid sale_item_id FK
        uuid item_id FK
        uuid inventory_batch_id FK
        decimal quantity
        decimal unit_cost
        uuid inventory_transaction_id FK
    }
    payments {
        uuid id PK
        uuid branch_id FK
        uuid sale_id FK "nullable"
        uuid custom_order_id FK "nullable"
        uuid customer_id FK "nullable"
        uuid cash_session_id FK "nullable"
        uuid payment_account_id FK
        enum direction
        enum payment_method
        decimal amount
        decimal tendered_amount "nullable"
        decimal change_amount "nullable"
        string reference_number "nullable"
        string gateway "nullable"
        json gateway_payload "nullable"
        enum status
        uuid refund_id FK "nullable"
        datetime paid_at
        date business_date
        uuid received_by FK
        datetime created_at
    }
    refunds {
        uuid id PK
        uuid branch_id FK
        uuid sale_id FK
        string refund_number
        enum refund_type
        string reason
        decimal subtotal
        decimal tax_amount
        decimal amount
        enum refund_method
        enum status
        uuid cash_session_id FK "nullable"
        date business_date
        uuid created_by FK
        uuid approved_by FK "nullable"
        datetime approved_at "nullable"
        datetime created_at
    }
    refund_items {
        uuid id PK
        uuid refund_id FK
        uuid sale_item_id FK
        decimal quantity
        decimal amount
        decimal tax_amount
        enum item_condition
        bool restocked
        uuid inventory_transaction_id FK "nullable"
        uuid wastage_record_id FK "nullable"
    }
    custom_orders {
        uuid id PK
        uuid branch_id FK
        string order_number
        uuid customer_id FK
        uuid product_variant_id FK "nullable"
        string title
        string flavour "nullable"
        string size_description "nullable"
        decimal weight_kg "nullable"
        int tiers "nullable"
        bool is_eggless
        text design_notes "nullable"
        string message_on_item "nullable"
        uuid reference_attachment_id FK "nullable"
        enum fulfilment_type
        datetime due_at
        text delivery_address "nullable"
        decimal quoted_price
        decimal advance_amount
        enum status
        string cancel_reason "nullable"
        decimal advance_refund_amount
        uuid sale_id FK "nullable"
        uuid created_by FK
        int version
        datetime created_at
        datetime updated_at
    }
    customer_transactions {
        uuid id PK
        uuid branch_id FK
        uuid customer_id FK
        enum transaction_type "nullable"
        decimal debit
        decimal credit
        decimal balance_after
        string reference_type
        uuid reference_id
        string notes "nullable"
        uuid created_by FK
        datetime created_at
    }
    loyalty_transactions {
        uuid id PK
        uuid customer_id FK
        uuid branch_id FK
        enum transaction_type
        int points
        int balance_after
        uuid sale_id FK "nullable"
        date expires_on "nullable"
        string reason "nullable"
        uuid created_by FK "nullable"
        datetime created_at
    }
    customer_feedback {
        uuid id PK
        uuid customer_id FK "nullable"
        uuid sale_id FK "nullable"
        uuid product_variant_id FK "nullable"
        int rating
        text comment "nullable"
        enum channel
        datetime created_at
    }
    expenses {
        uuid id PK "see finance domain"
    }
    inventory_batches {
        uuid id PK "see inventory domain"
    }
    inventory_transactions {
        uuid id PK "see inventory domain"
    }
    items {
        uuid id PK "see catalog domain"
    }
    product_variants {
        uuid id PK "see catalog domain"
    }
    recipe_versions {
        uuid id PK "see production domain"
    }
    units {
        uuid id PK "see catalog domain"
    }
    wastage_records {
        uuid id PK "see inventory domain"
    }
    cash_sessions |o--o{ payments : "cash_session_id"
    cash_sessions |o--o{ refunds : "cash_session_id"
    cash_sessions |o--o{ sales : "cash_session_id"
    cash_sessions ||--o{ cash_movements : "cash_session_id"
    custom_orders |o--o{ payments : "custom_order_id"
    custom_orders |o--o{ sales : "custom_order_id"
    customers |o--o{ customer_feedback : "customer_id"
    customers |o--o{ payments : "customer_id"
    customers |o--o{ sales : "customer_id"
    customers ||--o{ custom_orders : "customer_id"
    customers ||--o{ customer_transactions : "customer_id"
    customers ||--o{ loyalty_transactions : "customer_id"
    expenses |o--o{ cash_movements : "expense_id"
    inventory_batches ||--o{ sale_item_allocations : "inventory_batch_id"
    inventory_transactions |o--o{ refund_items : "inventory_transaction_id"
    inventory_transactions ||--o{ sale_item_allocations : "inventory_transaction_id"
    items ||--o{ sale_item_allocations : "item_id"
    payment_accounts ||--o{ payments : "payment_account_id"
    product_variants |o--o{ custom_orders : "product_variant_id"
    product_variants |o--o{ customer_feedback : "product_variant_id"
    product_variants ||--o{ sale_items : "product_variant_id"
    recipe_versions |o--o{ sale_items : "recipe_version_id"
    refunds |o--o{ payments : "refund_id"
    refunds ||--o{ refund_items : "refund_id"
    sale_items ||--o{ refund_items : "sale_item_id"
    sale_items ||--o{ sale_item_allocations : "sale_item_id"
    sales |o--o{ custom_orders : "sale_id"
    sales |o--o{ customer_feedback : "sale_id"
    sales |o--o{ loyalty_transactions : "sale_id"
    sales |o--o{ payments : "sale_id"
    sales ||--o{ refunds : "sale_id"
    sales ||--o{ sale_items : "sale_id"
    units ||--o{ sale_items : "unit_id"
    wastage_records |o--o{ refund_items : "wastage_record_id"
```

## 7. Finance

Tables: `expenses`, `daily_closings`

```mermaid
erDiagram
    expenses {
        uuid id PK
        uuid branch_id FK
        string expense_number
        uuid category_id FK
        uuid supplier_id FK "nullable"
        string description
        decimal amount
        decimal tax_amount
        decimal total_amount
        date expense_date
        date period_start "nullable"
        date period_end "nullable"
        enum payment_method
        uuid payment_account_id FK "nullable"
        string reference_number "nullable"
        uuid attachment_id FK "nullable"
        bool is_recurring
        enum status
        uuid created_by FK
        uuid approved_by FK "nullable"
        uuid voided_by FK "nullable"
        string void_reason "nullable"
        datetime created_at
        datetime updated_at
    }
    daily_closings {
        uuid id PK
        uuid branch_id FK
        date business_date
        decimal gross_sales
        decimal discounts
        decimal returns_amount
        decimal net_sales
        decimal tax_collected
        decimal cogs
        decimal gross_profit
        decimal wastage_cost
        decimal expenses_total
        decimal operating_profit
        decimal purchases_total
        int order_count
        json payment_breakdown
        decimal inventory_value
        uuid closed_by FK "nullable"
        datetime closed_at
        bool is_locked
    }
    categories {
        uuid id PK "see catalog domain"
    }
    payment_accounts {
        uuid id PK "see sales domain"
    }
    suppliers {
        uuid id PK "see purchase domain"
    }
    categories ||--o{ expenses : "category_id"
    payment_accounts |o--o{ expenses : "payment_account_id"
    suppliers |o--o{ expenses : "supplier_id"
```

## 8. Analytics & AI

Tables: `daily_item_sales`, `forecast_runs`, `demand_forecasts`, `ai_recommendations`, `ai_recommendation_events`, `ai_prediction_logs`, `ai_feedback`, `ai_chat_sessions`, `ai_chat_messages`, `ai_tool_invocations`, `ai_daily_summaries`

```mermaid
erDiagram
    daily_item_sales {
        uuid branch_id PK,FK
        date business_date PK
        uuid product_variant_id PK,FK
        decimal quantity_sold
        decimal quantity_returned
        decimal net_sales
        decimal discount_amount
        decimal cogs
        int order_count
        int stockout_minutes "nullable"
        decimal wastage_qty
        bool is_holiday
        json event_tags "nullable"
        datetime refreshed_at
    }
    forecast_runs {
        uuid id PK
        uuid branch_id FK
        enum forecast_type
        string model_name
        string model_version
        json parameters "nullable"
        date training_window_start "nullable"
        date training_window_end "nullable"
        enum status
        json metrics "nullable"
        text error_message "nullable"
        datetime started_at
        datetime finished_at "nullable"
    }
    demand_forecasts {
        uuid id PK
        uuid forecast_run_id FK
        uuid branch_id FK
        uuid product_variant_id FK "nullable"
        uuid item_id FK "nullable"
        date target_date
        decimal predicted_qty
        decimal lower_bound "nullable"
        decimal upper_bound "nullable"
        decimal confidence_level "nullable"
        enum data_sufficiency
        decimal actual_qty "nullable"
        datetime created_at
    }
    ai_recommendations {
        uuid id PK
        uuid branch_id FK
        enum recommendation_type "nullable"
        string title
        text description
        enum priority
        decimal confidence_score "nullable"
        json evidence
        json assumptions "nullable"
        json proposed_action "nullable"
        json estimated_impact "nullable"
        enum status
        string dedup_key "nullable"
        enum source
        string model_version "nullable"
        uuid prediction_log_id FK "nullable"
        datetime valid_until "nullable"
        uuid reviewed_by FK "nullable"
        datetime reviewed_at "nullable"
        string review_note "nullable"
        uuid executed_by FK "nullable"
        datetime executed_at "nullable"
        string execution_reference_type "nullable"
        uuid execution_reference_id "nullable"
        json actual_impact "nullable"
        datetime evaluated_at "nullable"
        datetime created_at
        datetime updated_at
    }
    ai_recommendation_events {
        uuid id PK
        uuid recommendation_id FK
        string from_status "nullable"
        string to_status
        uuid actor_id FK "nullable"
        enum actor_type
        string note "nullable"
        json payload "nullable"
        datetime created_at
    }
    ai_prediction_logs {
        uuid id PK
        uuid branch_id FK
        enum prediction_type
        string subject_type "nullable"
        uuid subject_id "nullable"
        string model_version
        json input_snapshot
        json prediction_result
        json confidence_interval "nullable"
        json actual_result "nullable"
        json error_metrics "nullable"
        datetime created_at
        datetime resolved_at "nullable"
    }
    ai_feedback {
        uuid id PK
        uuid recommendation_id FK "nullable"
        uuid chat_message_id FK "nullable"
        uuid user_id FK
        enum feedback_type
        int rating "nullable"
        text feedback_text "nullable"
        json actual_impact "nullable"
        datetime created_at
    }
    ai_chat_sessions {
        uuid id PK
        uuid branch_id FK
        uuid user_id FK
        string title "nullable"
        datetime created_at
        datetime last_message_at "nullable"
        datetime archived_at "nullable"
    }
    ai_chat_messages {
        uuid id PK
        uuid session_id FK
        enum role
        text content
        json structured_answer "nullable"
        string model "nullable"
        int input_tokens "nullable"
        int output_tokens "nullable"
        int latency_ms "nullable"
        datetime created_at
    }
    ai_tool_invocations {
        uuid id PK
        uuid chat_message_id FK "nullable"
        uuid user_id FK
        uuid branch_id FK
        string tool_name
        json arguments
        bool authorized
        string denial_reason "nullable"
        json result_summary "nullable"
        enum status
        int duration_ms "nullable"
        datetime created_at
    }
    ai_daily_summaries {
        uuid id PK
        uuid branch_id FK
        date business_date
        uuid daily_closing_id FK "nullable"
        json metrics
        text summary_text
        json highlights "nullable"
        string model
        datetime created_at
    }
    daily_closings {
        uuid id PK "see finance domain"
    }
    items {
        uuid id PK "see catalog domain"
    }
    product_variants {
        uuid id PK "see catalog domain"
    }
    ai_chat_messages |o--o{ ai_feedback : "chat_message_id"
    ai_chat_messages |o--o{ ai_tool_invocations : "chat_message_id"
    ai_chat_sessions ||--o{ ai_chat_messages : "session_id"
    ai_prediction_logs |o--o{ ai_recommendations : "prediction_log_id"
    ai_recommendations |o--o{ ai_feedback : "recommendation_id"
    ai_recommendations ||--o{ ai_recommendation_events : "recommendation_id"
    daily_closings |o--o{ ai_daily_summaries : "daily_closing_id"
    forecast_runs ||--o{ demand_forecasts : "forecast_run_id"
    items |o--o{ demand_forecasts : "item_id"
    product_variants |o--o{ demand_forecasts : "product_variant_id"
    product_variants ||--o{ daily_item_sales : "product_variant_id"
```

## 9. Notifications

Tables: `notification_rules`, `notifications`

```mermaid
erDiagram
    notification_rules {
        uuid id PK
        uuid branch_id FK "nullable"
        enum event_type "nullable"
        bool is_enabled
        json thresholds "nullable"
        enum severity
        json channels
        json recipient_role_ids "nullable"
        int cooldown_minutes
        uuid updated_by FK "nullable"
        datetime updated_at
    }
    notifications {
        uuid id PK
        uuid branch_id FK "nullable"
        uuid user_id FK
        string event_type
        enum severity
        string title
        text body "nullable"
        json data "nullable"
        string link "nullable"
        string dedup_key "nullable"
        enum channel
        enum delivery_status
        datetime read_at "nullable"
        datetime created_at
    }
```

