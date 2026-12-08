/*
|--------------------------------------------------------------------------
| EXACT MONEY COMPARISON
|--------------------------------------------------------------------------
| Nilai uang tidak pernah dibandingkan sebagai float. Semua nilai
| dinormalisasi ke satuan sen (BigInt) lebih dulu.
*/

const toCents = (value) => {
    if (value === null || value === undefined) {
        return null;
    }

    const text = String(value).trim();

    if (!/^\d+(\.\d{1,2})?$/.test(text)) {
        return null;
    }

    const [whole, fraction = ""] = text.split(".");

    return BigInt(whole) * 100n + BigInt((fraction + "00").slice(0, 2));
};

const amountsEqual = (...values) => {
    if (values.length === 0) {
        return false;
    }

    const cents = values.map(toCents);

    return cents.every((value) => value !== null && value === cents[0]);
};

module.exports = {
    toCents,
    amountsEqual,
};
