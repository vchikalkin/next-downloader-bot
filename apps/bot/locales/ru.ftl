bot-name = Next Downloader Bot | TikTok, Instagram, YouTube, Pinterest

description =
    🎬 Отправьте ссылку TikTok, Instagram, YouTube или Pinterest. 📥 Скачаю видео, фото, Reels или Shorts без водяного знака и пришлю текст поста. Можно добавить бота в группу.

    Поддержка: @vchikalkin
    Поблагодарить: https://t.me/next_downloader_bot?start=donate

short-description =
    🎬 Видео и фото без водяного знака.
    Поддержка: @vchikalkin
    Поблагодарить: https://t.me/next_downloader_bot?start=donate


start =
    .description = Запустить бота

plus =
    .description = До 20 мин и 500 МБ

donate =
    .description = Поблагодарить

terms =
    .description = Условия Plus

paysupport =
    .description = Помощь с оплатой

support =
    .description = Поддержка

grant =
    .description = Plus на 7 дней

stats =
    .description = Статистика

users =
    .description = Пользователи

tariffs =
    .description = Тарифы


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
err-video-duration-unknown = 🚫 Не удалось узнать длину видео
err-video-too-long = 🚫 Видео длиннее 20 минут
err-file-too-big = 🚫 Файл больше 50 МБ
err-file-too-big-plus = 🚫 Файл больше 500 МБ
err-plus-in-private = { $text }
    Plus откроется в личке с ботом.
err-stream = 🚫 Прямые эфиры не скачиваю

msg-welcome = Отправьте ссылку TikTok, Instagram, YouTube или Pinterest. Скачаю видео или фото без водяного знака и пришлю текст поста
msg-unhandled = Отправьте ссылку TikTok, Instagram, YouTube или Pinterest

plus-title = ⭐ <b>Plus</b>
plus-lead = Ролики до 1080p, Shorts до 720p, 20 минут и 500 МБ
plus-line-month = ★ 1 месяц: { $price } звёзд, продление каждые 30 дней
plus-line-3 = ★ 3 месяца: { $price } звёзд
plus-line-6 = ★ 6 месяцев: { $price } звёзд
plus-line-year = ★ 1 год: { $price } звёзд
plus-line-trial = 🎁 Пробные 3 дня
plus-sales-paused = Оплату сейчас не принимаю
plus-tariff-off = Этот срок сейчас не продаётся

plus-active = ⭐ <b>Plus</b> активен до { $date }
plus-activated = ⭐ Plus активирован до { $date }. Отправьте ссылку ещё раз.
plus-trial-started = ⭐ Plus активирован до { $date }
plus-button = Увеличить до 20 мин
plus-size-button = Увеличить до 500 МБ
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

    🎬 Ролики до 1080p, Shorts до 720p, до 20 минут
    📦 Файл до 500 МБ
    🚫 Прямые эфиры не скачиваю

    👤 Подписка личная
    ⭐ Оплата звёздами

    { $plans }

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
period-month = ★ 1 месяц · { $price }
period-3 = ★ 3 месяца · { $price }
period-6 = ★ 6 месяцев · { $price }
period-year = ★ 1 год · { $price }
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
admin-users-empty = Пока нет пользователей
admin-users-title = Пользователи
admin-users-prev = ‹
admin-users-next = ›
admin-users-missing = Пользователь не найден
admin-users-grant = Plus на 7 дней
admin-users-id = 🆔 ID: <code>{ $id }</code>
admin-users-username = 👤 @{ $username }
admin-users-no-username = Без username
admin-users-plus-until = ⭐ Plus до { $date }
admin-users-plus-ended = ⭐ Plus до { $date }, срок вышел
admin-users-free = Plus нет
admin-users-kind = 📋 Тариф: { $kind }
admin-users-kind-trial = пробный
admin-users-kind-month = месяц
admin-users-kind-prepaid = { $months } мес.
admin-users-kind-year = год
admin-users-kind-admin = выдача
admin-users-trial-yes = Пробный период: { $date }
admin-users-trial-no = Пробный период не использован
admin-users-renew-yes = Автопродление: да
admin-users-renew-no = Автопродление: нет
admin-users-grants = Выдачи: { $count }
admin-users-created = Появился { $date }
admin-users-payments = 💳 Платежи
admin-users-payments-empty = Платежей нет
admin-users-payment = { $amount } ★ · { $kind } · { $status } · { $date }
admin-users-payment-plus = Plus
admin-users-payment-donate = донат
admin-users-status-paid = оплачен
admin-users-status-refunded = возврат
pay-failed-refund = Оплата прошла, но Plus не включился. Звёзды вернул. Если их нет на балансе, отправьте /paysupport
admin-tariffs-title = Тарифы Plus
admin-tariff-name-month = 1 месяц
admin-tariff-name-3 = 3 месяца
admin-tariff-name-6 = 6 месяцев
admin-tariff-name-year = 1 год
admin-tariff-price = Цена: { $price } ★
admin-tariff-on = Статус: продаётся
admin-tariff-off = Статус: выключен
admin-tariff-list-off = выкл
admin-tariff-edit = Изменить цену
admin-tariff-disable = Выключить
admin-tariff-enable = Включить
admin-tariff-ask-price = Пришлите цену в звёздах, целое число от 1 до 10000
admin-tariff-bad-price = Нужно целое число от 1 до 10000
admin-tariff-confirm-off = Выключить { $name }? Этого срока не будет в /plus
