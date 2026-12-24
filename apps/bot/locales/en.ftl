bot-name = Next Downloader Bot | TikTok, Instagram, YouTube, Pinterest

description =
    🎬 Send a TikTok, Instagram, YouTube, or Pinterest link. 📥 I'll download the video, photos, Reels, or Shorts without a watermark and include the post text. You can add the bot to a group.

    Support: @vchikalkin
    Thank the bot: https://t.me/next_downloader_bot?start=donate

short-description =
    🎬 Videos and photos without a watermark.
    Support: @vchikalkin
    Thanks: https://t.me/next_downloader_bot?start=donate


start =
    .description = Start the bot

plus =
    .description = Up to 20 min and 500 MB

donate =
    .description = Thank the bot

terms =
    .description = Plus terms

paysupport =
    .description = Payment help

support =
    .description = Support

grant =
    .description = Plus for 7 days

stats =
    .description = Stats

users =
    .description = Users

tariffs =
    .description = Tariffs


err-invalid-url = ❌ That link doesn't look right. Send a TikTok, Instagram, YouTube, or Pinterest link.
err-invalid-download-urls = 🔍 Couldn't find a file to download. The post may be deleted or unavailable.
err-generic = ⚠️ Something went wrong. Try again in a few seconds
err-limit-exceeded = 🚫 Too many requests. Please wait a moment.

downloading-started = ⏳ Downloading…
msg-sent-by = by { $username } from

err-invalid-tiktok-response = 🔍 Couldn't get this TikTok. It may be deleted or unavailable.
err-invalid-instagram-response = 🔍 Couldn't get this Instagram post. It may be deleted or unavailable.
err-invalid-pinterest-response = 🔍 Couldn't get this pin. It may be deleted or unavailable.
err-video-duration-exceeded = 🚫 This video is too long
err-video-duration-unknown = 🚫 Couldn't tell how long this video is
err-video-too-long = 🚫 This video is longer than 20 minutes
err-file-too-big = 🚫 This file is larger than 50 MB
err-file-too-big-plus = 🚫 This file is larger than 500 MB
err-plus-in-private = { $text }
    Plus will open in a private chat with the bot.
err-stream = 🚫 I can't download live streams.

msg-welcome = Send a TikTok, Instagram, YouTube, or Pinterest link. I'll download the video or photo without a watermark and include the post text.
msg-unhandled = Send a TikTok, Instagram, YouTube, or Pinterest link

plus-title = ⭐ <b>Plus</b>
plus-lead = Videos up to 1080p, Shorts up to 720p, 20 minutes, and 500 MB
plus-line-month = ★ 1 month: { $price } Stars, renews every 30 days
plus-line-3 = ★ 3 months: { $price } Stars
plus-line-6 = ★ 6 months: { $price } Stars
plus-line-year = ★ 1 year: { $price } Stars
plus-line-trial = 🎁 3-day trial
plus-sales-paused = I'm not accepting payment right now
plus-tariff-off = This period is not for sale right now

plus-active = ⭐ <b>Plus</b> is active until { $date }
plus-activated = ⭐ Plus is active until { $date }. Send the link again.
plus-trial-started = ⭐ Plus is active until { $date }
plus-button = Increase to 20 min
plus-size-button = Increase to 500 MB
plus-terms-confirm = Read /terms before paying
plus-accept = I accept the terms
plus-back = Back
plus-pay = ★ Pay { $price }
plus-invoice-title = Plus
plus-invoice-month = Plus for 1 month, renews every 30 days
plus-invoice-prepaid = Plus for { $months } months
terms-text =
    📋 <b>Plus terms</b>

    🎬 Videos up to 1080p, Shorts up to 720p, up to 20 minutes
    📦 Files up to 500 MB
    🚫 I can't download live streams.

    👤 Personal subscription
    ⭐ Pay with Telegram Stars

    { $plans }

    🎁 3-day trial

    Plus didn't show up? Send /paysupport
    Payment questions: @vchikalkin
    Telegram Support can't help with bot payments.
paysupport-text =
    For payment questions, write to @vchikalkin
    Telegram Support can't help with purchases in this bot.
support-text = Support: @vchikalkin
donate-text = ❤️ If the bot helped you, I'd appreciate your support.
donate-thanks = ❤️ Thank you for the support
donate-invoice-title = Support the bot
donate-invoice-text = You're sending { $amount } Stars.
donate-card-button = Russian cards
period-month = ★ 1 month · { $price }
period-3 = ★ 3 months · { $price }
period-6 = ★ 6 months · { $price }
period-year = ★ 1 year · { $price }
trial-button = 3-day trial
terms-button = Terms
admin-stats =
    Users: { $users }
    Active Plus: { $plusNow }
    Trials: { $trials }
    Payments: { $payments } · ★ { $stars }
    Grants: { $grants }
admin-granted = Granted Plus to { $id } until { $date }
admin-grant-help = Send /grant with a Telegram ID: /grant 123456789. Or reply /grant to that person's message.
admin-users-empty = No users yet
admin-users-title = Users
admin-users-prev = ‹
admin-users-next = ›
admin-users-missing = User not found
admin-users-grant = Plus for 7 days
admin-users-id = 🆔 ID: <code>{ $id }</code>
admin-users-username = 👤 @{ $username }
admin-users-no-username = No username
admin-users-plus-until = ⭐ Plus until { $date }
admin-users-plus-ended = ⭐ Plus until { $date }, expired
admin-users-free = No Plus
admin-users-kind = 📋 Plan: { $kind }
admin-users-kind-trial = trial
admin-users-kind-month = month
admin-users-kind-prepaid = { $months } mo.
admin-users-kind-year = year
admin-users-kind-admin = grant
admin-users-trial-yes = Trial: { $date }
admin-users-trial-no = Trial unused
admin-users-renew-yes = Auto-renew: yes
admin-users-renew-no = Auto-renew: no
admin-users-grants = Grants: { $count }
admin-users-created = Since { $date }
admin-users-payments = 💳 Payments
admin-users-payments-empty = No payments
admin-users-payment = { $amount } ★ · { $kind } · { $status } · { $date }
admin-users-payment-plus = Plus
admin-users-payment-donate = donate
admin-users-status-paid = paid
admin-users-status-refunded = refunded
pay-failed-refund = Payment went through, but Plus didn't start. I refunded the Stars. If they aren't back, send /paysupport.
admin-tariffs-title = Plus tariffs
admin-tariff-name-month = 1 month
admin-tariff-name-3 = 3 months
admin-tariff-name-6 = 6 months
admin-tariff-name-year = 1 year
admin-tariff-price = Price: { $price } ★
admin-tariff-on = Status: on sale
admin-tariff-off = Status: off
admin-tariff-list-off = off
admin-tariff-edit = Change price
admin-tariff-disable = Turn off
admin-tariff-enable = Turn on
admin-tariff-ask-price = Send the price in Stars, a whole number from 1 to 10000
admin-tariff-bad-price = Need a whole number from 1 to 10000
admin-tariff-confirm-off = Turn off { $name }? It will leave /plus
