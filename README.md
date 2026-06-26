Краткое описание архитектуры
Сквозной сценарий «Покупка продукта» (красный путь на схеме)
Клиент → API Gateway (TLS, auth, rate-limit).
Gateway → Orders Service (принимает заявку с идемпотентности-ключом).
Orders синхронно вызывает Wallets Service — пре-авторизует сумму (hold).
Orders → Exchange / Market Maker — исполнение сделки.
Orders публикует событие OrderExecuted в Event Bus.
Wallets Service (подписчик) — списывает hold в фактическое списание, начисляет активы.
Notifications Service (подписчик) — пушит обновление портфеля и e-mail пользователю.
1. Что осознанно упрощено / вынесено за скобки
Отчётность, налоги, compliance-отчёты регулятору — отдельная аналитическая система (Data Warehouse), не показана.
SSO / OAuth-провайдеры, MFA-провайдеры — схлопнуты в API Gateway.
Market Data / котировки в реальном времени — отдельный стриминг-сервис (WebSocket), не показан.
Биржа / маркетмейкер показан как одна внешняя «чёрная коробка» — в реальности их может быть несколько с роутингом.
Аудит, логирование, observability (Prometheus, Jaeger, ELK) — инфраструктурный слой, опущен для читаемости.
DR/backup, мульти-регион — не рассматриваются.
Роли (admin, compliance officer) и внутренние админ-панели — за скобками.
2. Ключевые принятые решения
Архитектура и границы доверия
Единая точка входа — API Gateway, который терминирует TLS, делает authN/authZ, rate-limit и валидацию. Всё, что внутри « Trusted Internal Zone», не верит внешнему миру, но доверяет друг другу по mTLS/service-mesh.
Граница доверия проведена явно: внешние провайдеры (KYC, Payment, Exchange) — untrusted; внутренние сервисы — trusted; клиент — untrusted.
Saga-паттерн (orchestration через Event Bus) для распределённых транзакций между Orders ↔ Wallets ↔ Payouts. Это даёт устойчивость к падениям внешних интеграций: если Exchange упал после холда — Saga делает компенсирующее действие (release hold).
Деньги считаются корректно
Ledger в Wallets Service — append-only, все суммы в минорных единицах (центах/копейках) и хранятся как BIGINT/numeric, без float.
Каждая операция — двойная запись (debit/credit), баланс = сумма записей.
Все изменения — через идемпотентные команды с idempotency-key (защита от повторных списаний при retry).
Устойчивость к падениям внешних систем
Все вызовы наружу — через outbox pattern: сервис сначала пишет событие в свою БД в одной транзакции, потом отдельный relay публикует его в шину. Потеря шины = retry, потеря провайдера = очередь повторных попыток с экспоненциальным backoff и DLQ.
Circuit breaker на вызовах KYC/Payment/Exchange.
Асинхронная модель: пользователь получает «заявка принята», а финальный статус — по WebSocket/poll.
Защита PII
PII (паспорт, фото, адрес) хранится только в Users/KYC Service, в отдельной БД, шифрование at-rest (AES-256), ключи в KMS.
В остальные сервисы уходят только internal_user_id и статус KYC (verified/level). Никаких паспортных данных в шине и логах.
Токенизация/псевдонимизация для аналитики.
Идемпотентность
На уровне API Gateway — Idempotency-Key header.
На уровне каждого сервиса — уникальный ключ операции в БД + состояние (UNIQUE constraint).
Edge cases, которые подсвечены, но не раскрыты
Двойное списание при retry после таймаута (решено идемпотентностью + 2PC-подобным холдом).
Частичное исполнение ордера на бирже — требует состояния PARTIALLY_FILLED и компенсации.
Race condition между выводом и покупкой — решено row-level lock'ом в ledger или optimistic locking по версии счёта.
Базовые сущности БД (без детализации)
users: id, kyc_status, created_at
accounts: id, user_id, currency, balance (bigint), version
ledger_entries: id, account_id, amount, type (hold/debit/credit), idempotency_key, created_at
products: id, ticker, type, currency, status
orders: id, user_id, product_id, side, qty, price, status, idempotency_key
payouts: id, user_id, amount, status, provider_ref