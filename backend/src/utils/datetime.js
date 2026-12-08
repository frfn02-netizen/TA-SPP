/*
|--------------------------------------------------------------------------
| MYSQL DATETIME NORMALIZATION
|--------------------------------------------------------------------------
| Midtrans sends wall-clock strings. MySQL DATETIME only accepts
| YYYY-MM-DD HH:MM:SS, so ISO strings are flattened without shifting the
| timezone offset.
*/

const MYSQL_DATETIME = /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/;
const ISO_DATETIME = /^(\d{4}-\d{2}-\d{2})[T ](\d{2}:\d{2}:\d{2})/;

const toMysqlDateTime = (value) => {
    if (value === null || value === undefined || value === "") {
        return null;
    }

    const text = String(value).trim();

    if (MYSQL_DATETIME.test(text)) {
        return text;
    }

    const match = text.match(ISO_DATETIME);

    if (!match) {
        return null;
    }

    return `${match[1]} ${match[2]}`;
};

module.exports = {
    toMysqlDateTime,
};
