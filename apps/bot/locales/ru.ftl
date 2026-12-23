bot-name = Next Downloader Bot | TikTok, Instagram, YouTube, Pinterest

description =
    🎬 Отправьте ссылку TikTok, Instagram, YouTube или Pinterest. 📥 Скачаю видео, фото, Reels или Shorts без водяного знака и пришлю текст поста. Можно добавить бота в группу.

    Поддержка: @vchikalkin
    Поблагодарить: https://t.me/next_downloader_bot?start=donate

short-description =
    🎬 Скачаю видео и фото без водяного знака.
    Поддержка: @vchikalkin
    Поблагодарить: /donate


start =
    .description = Запустить бота

plus =
    .description = Plus

donate =
    .description = Поблагодарить

terms =
    .description = Условия

paysupport =
    .description = Помощь с оплатой

support =
    .description = Поддержка

grant =
    .description = Выдать Plus

stats =
    .description = Статистика


err-invalid-url = ❌ Неверная ссылка. Отправьте ссылку TikTok, Instagram, YouTube или Pinterest
err-invalid-download-urls = 🔍 Не удалось найти файл. Запись удалена или недоступна
err-generic = ⚠️ Что-то пошло не так. Попробуйте через несколько секунд
err-limit-exceeded = 🚫 Слишком много запросов. Подождите

downloading-started = ⏳ Скачиваю…
msg-sent-by = Прислал { $username } из

err-invalid-tiktok-response = 🔍 Не удалось получить это видео TikTok. Оно удалено или недоступно
err-invalid-instagram-response = 🔍 Не удалось получить эту запись Instagram. Она удалена или недоступна
err-invalid-pinterest-response = 🔍 Не удалось получить этот пин. Он удалён или недоступен
err-video-duration-exceeded = 🚫 Видео слишком длинное
err-file-too-big = 🚫 Файл слишком большой
err-stream = 🚫 Прямые эфиры не скачиваю
err-large-file-busy = ⏳ Сейчас скачивается большой файл. Подождите

msg-welcome = Отправьте ссылку TikTok, Instagram, YouTube или Pinterest. Скачаю видео или фото без водяного знака и пришлю текст поста
msg-unhandled = Отправьте ссылку TikTok, Instagram, YouTube или Pinterest

plus-title = ⭐ <b>Plus</b>
plus-lead = До 1080p и 20 минут
plus-line-month = ★ 1 месяц: 150 звёзд, продление каждые 30 дней
plus-line-3 = ★ 3 месяца: 400 звёзд
plus-line-6 = ★ 6 месяцев: 700 звёзд
plus-line-year = ★ 1 год: 1100 звёзд
plus-line-trial = 🎁 Пробные 3 дня

plus-active = ⭐ <b>Plus</b> активен до { $date }
plus-activated = ⭐ Plus активирован до { $date }
plus-trial-started = ⭐ Plus активирован до { $date }
plus-button = Plus
plus-terms-confirm = Перед оплатой откройте /terms
plus-accept = Принимаю условия
plus-back = Назад
plus-pay = ★ Оплатить { $price }
plus-invoice-title = Plus
plus-invoice-month = Plus на 1 месяц, продление каждые 30 дней
plus-invoice-prepaid = { $months ->
        [one] Plus на { $months } месяц
        [few] Plus на { $months } месяца
       *[other] Plus на { $months } месяцев
    }
terms-text =
    📋 <b>Условия Plus</b>

    🎬 До 1080p и 20 минут
    📦 Файл до 500 МБ
    🚫 Прямые эфиры не скачиваю

    👤 Подписка личная
    ⭐ Оплата звёздами

    ★ 1 месяц: 150 звёзд, продление каждые 30 дней
    ★ 3 месяца: 400 звёзд
    ★ 6 месяцев: 700 звёзд
    ★ 1 год: 1100 звёзд

    🎁 Пробные 3 дня

    Plus не появился: /paysupport
    По вопросам оплаты: @vchikalkin
    Поддержка Telegram с оплатой в боте не поможет
paysupport-text =
    По вопросам оплаты напишите @vchikalkin
    Поддержка Telegram с покупками в боте не поможет
support-text = Поддержка: @vchikalkin
donate-text = ❤️ Если бот вам пригодился, буду рад поддержке
donate-thanks = ❤️ Благодарю за поддержку
donate-invoice-title = Поддержка бота
donate-invoice-text = { $amount ->
        [one] Вы отправляете { $amount } звезду
        [few] Вы отправляете { $amount } звезды
       *[other] Вы отправляете { $amount } звёзд
    }
donate-card-button = Российские карты
period-month = ★ 1 месяц · 150
period-3 = ★ 3 месяца · 400
period-6 = ★ 6 месяцев · 700
period-year = ★ 1 год · 1100
trial-button = Пробные 3 дня
terms-button = Условия
admin-stats =
    Пользователи: { $users }
    Активный Plus: { $plusNow }
    Пробный период: { $trials }
    Платежи: { $payments } · ★ { $stars }
    Выдачи: { $grants }
admin-granted = Plus выдан { $id } до { $date }
admin-grant-help = Напишите /grant и Telegram ID: /grant 123456789. Или ответьте /grant на сообщение этого человека.
pay-failed-refund = Оплата прошла, но Plus не включился. Звёзды вернул. Если их нет на балансе, отправьте /paysupport
