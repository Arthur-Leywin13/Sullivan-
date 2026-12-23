require('dotenv').config()



const channelRequired = [
    {name: "˹ ʟᴇɢᴀᴄʏ ʟᴀʙs ˼ !!", href: "https://t.me/Legacy_labs_bot"},
    {name: "˹ ʟᴇɢᴀᴄʏ ᴏғғɪᴄɪᴀʟ ᴛᴇᴄʜ ˼ !!", href: "https://t.me/Legacy_Tech_Official"},
    {name: "˹ʟᴇɢᴀᴄʏ ᴅᴇsɪɢɴᴇʀ ˼", href: "https://t.me/designer_gabriellz"},
    {name: "˹ ʟᴇɢᴀᴄʏ ᴘᴀɪᴅ ᴘʀᴏᴏғ ˼", href: "https://t.me/legacy_paid_proof"},
    {name: "˹ ʟᴇɢᴀᴄʏ x ˼", href: "https://t.me/Legacy_xmd"},
    {name: "˹ ʟᴇɢᴀᴄʏ ɢɪᴠᴇᴀᴡᴀʏs ˼", href: "https://t.me/Legacy_giveaways"},
]


module.exports = {
    channelRequired,
    NAME_BOT: "˹ ʟᴇɢᴀᴄʏ ᴘᴏsᴛ ᴍᴀɴᴀɢᴇʀ ˼",

    TELEGRAM_TOKEN: process.env.TELEGRAM_TOKEN,

    OWNER_ID: process.env.OWNER_ID || 8817993331,
    OWNER_URL: process.env.OWNER_URL || "https://t.me/Lithe_boy",
    OFFICIAL_CHANNEL: "https://t.me/Legacy_Tech_Official",
}