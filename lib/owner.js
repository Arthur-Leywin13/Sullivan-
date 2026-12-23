const { OWNER_ID } = require('../config/env');


function isOwnerId(telegramId) {
    return telegramId != null
        && OWNER_ID != null
        && String(telegramId) === String(OWNER_ID);
}


module.exports = { isOwnerId };
