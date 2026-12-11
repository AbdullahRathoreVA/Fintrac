"""Shared vocabulary: categories, channels, cities and the model feature list.

One module so the simulator, the feature builder, the API and the tests can
never disagree about column names or order.
"""

CITIES = ["Karachi", "Lahore", "Islamabad", "Rawalpindi", "Faisalabad",
          "Multan", "Peshawar", "Quetta", "Hyderabad", "Sialkot"]

# category -> (typical amount in PKR, channel it usually goes through)
CATEGORIES = {
    "grocery": (2500, "pos"),
    "fuel": (4000, "pos"),
    "restaurant": (3000, "pos"),
    "utilities": (6000, "ecommerce"),
    "clothing": (5500, "pos"),
    "electronics": (30000, "ecommerce"),
    "travel": (40000, "ecommerce"),
    "mobile_topup": (600, "ecommerce"),
    "online_marketplace": (6000, "ecommerce"),
    "gift_cards": (7000, "ecommerce"),
    "crypto_exchange": (45000, "ecommerce"),
    "p2p_transfer": (12000, "wallet_transfer"),
    "atm_cash": (10000, "atm"),
}
CHANNELS = ["pos", "ecommerce", "wallet_transfer", "atm"]

# Columns that identify an entity or reveal the answer. They are kept for the
# dashboard but must never reach a model (checked in tests/test_leakage.py).
ID_COLUMNS = ["txn_id", "customer_id", "merchant_id", "device_id", "payee_id", "ts"]
LABEL_COLUMNS = ["is_fraud", "scenario"]

NUMERIC_FEATURES = [
    "amount_log", "amount_z", "hour", "is_night", "is_weekend",
    "new_device", "new_city", "new_counterparty",
    "txn_count_1h", "txn_count_24h", "amount_sum_24h_log",
    "mins_since_prev_log", "account_age_days_log",
    "device_customers_prior", "payee_senders_prior",
]
FEATURES = (NUMERIC_FEATURES
            + [f"ch_{c}" for c in CHANNELS]
            + [f"cat_{c}" for c in CATEGORIES])

# Plain-language names for the investigator view.
FEATURE_LABELS = {
    "amount_log": "Transaction amount",
    "amount_z": "Amount vs. this customer's usual spend",
    "hour": "Hour of day",
    "is_night": "Night-time activity (00:00-05:59)",
    "is_weekend": "Weekend",
    "new_device": "Device not seen before for this customer",
    "new_city": "City not seen before for this customer",
    "new_counterparty": "First payment to this merchant/payee",
    "txn_count_1h": "Transactions in the previous hour",
    "txn_count_24h": "Transactions in the previous 24 hours",
    "amount_sum_24h_log": "Amount spent in the previous 24 hours",
    "mins_since_prev_log": "Time since previous transaction",
    "account_age_days_log": "Account age",
    "device_customers_prior": "Other customers seen on this device",
    "payee_senders_prior": "Distinct senders to this payee",
    **{f"ch_{c}": f"Channel: {c.replace('_', ' ')}" for c in CHANNELS},
    **{f"cat_{c}": f"Category: {c.replace('_', ' ')}" for c in CATEGORIES},
}
