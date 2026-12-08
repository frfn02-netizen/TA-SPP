/*
|--------------------------------------------------------------------------
| PAYMENT ATTEMPT STATE MACHINE
|--------------------------------------------------------------------------
| Terminal states never downgrade. EXPIRE is not terminal because Midtrans
| can send settlement after expire when the payment was actually captured.
| Repeating the current state is handled as a no-op by the caller, not as a
| transition.
*/

const TERMINAL_STATES = new Set([
    "SETTLEMENT",
    "CANCEL",
    "DENY",
    "FAILED",
]);

const canTransition = (from, to) => {
    if (!from || !to || from === to) {
        return false;
    }

    if (TERMINAL_STATES.has(from)) {
        return false;
    }

    if (to === "SETTLEMENT") {
        return (
            from === "PENDING" ||
            from === "EXPIRE" ||
            from === "SUPERSEDED"
        );
    }

    if (to === "EXPIRE" || to === "CANCEL" || to === "DENY") {
        return from === "PENDING";
    }

    return false;
};

const isTerminal = (status) => TERMINAL_STATES.has(status);

module.exports = {
    TERMINAL_STATES,
    canTransition,
    isTerminal,
};
