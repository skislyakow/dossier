# Agents

## Setup
- Tooling: [uv](https://docs.astral.sh/uv/) — зависимости описаны в `pyproject.toml`, лок в `uv.lock` (закоммичен), версия Python пинится в `.python-version` (3.12). Установка uv: `pip install uv` или по докам
- `uv sync --frozen` создаёт/обновляет `.venv/`; команды запускаются через `uv run` (активация venv не нужна)
- Django: 6.0.4
- Run dev server: `uv run manage.py runserver`
- Agent skills: после первого клонирования выполнить `npx skills experimental_install` — восстанавливает `.agents/skills/` из закоммиченного `skills-lock.json` (хеши версий пинятся там же; сам каталог `.agents/` в git не входит)

## Structure
- `config/` — Django project settings (settings.py, urls.py, wsgi.py, asgi.py)
- `main/` — Main app (views, models, admin, widgets, management/commands)
- `main/views.py` — views + JSON API (`api_skills`/`api_projects`/`api_tags`/…). `api_skills` возвращает `{skills: [{name, category, category_label, size, tag}], categories: [{code, label}]}` — названия категорий отдаёт сервер (`CATEGORY_CHOICES`), клиент их не дублирует. `api_contact` возвращает готовые `href`/`external`/`type_label` (сборку ссылок mailto/t.me/github делает модель `ContactInfo.href()`), клиент только рендерит. `robots_txt` (`/robots.txt`, закрывает `/admin/` и `/api/`, указывает sitemap) и `sitemap_xml` (`/sitemap.xml`, канонические `/` и `/resume/` из `settings.SITE_URL`) — SEO-вью в корне (nginx проксирует корень в gunicorn).
- `main/taxonomy.py` — **единый владелец таксономии**: `skill_size()` (5+→xl / 3–4→lg / 1–2→md / 0→sm), `resolve_tag()` (`filter_tag || name`), `tag_cloud()`/`tag_counts()` (частоты тегов опубликованных проектов). Используется в `api_skills`, `api_tags` и `audit_content` — пороги и резолв меняются в одном месте, JS размеры не считает. Подробности — `docs/adr/0001-taxonomy-owned-by-server.md`
- `main/seo.py` — `person_json_ld()` собирает schema.org `Person` из CMS (ResumeProfile/ContactInfo/Skill) для `<head>` главной: name/jobTitle/description/url/image/address/sameAs (github+telegram, без email)/knowsAbout; `<`/`>`/`&` экранируются в `\uXXXX`, поэтому в шаблон вставляется через `|safe`. SEO-вью `robots_txt`/`sitemap_xml` живут в `main/views.py`
- `main/badge_utils.py` — серверный резолв бейджей: реестр `BADGE_SOURCES` (`source → {label, icon, group, resolve}`) — единственный источник правды, из него строится каталог пикера бейджей в `widgets.py`, резолверы `resolve_badge`/`resolve_badges` и coverage-тест `BadgeSourceRegistryTest`. Чистые трансформации (`_format_downloads`/`_format_date`/`_parse_python_versions`). `enrich_project` подтягивает данные через `main/fetch.py`. Подробности — `docs/adr/0002-badge-registry.md`
- `main/fetch.py` — **единый кэшированный fetch-адаптер** (порт): одна политика TTL на всё приложение (`CACHE_OK` 6ч успех / `CACHE_FAIL` 5мин сбой внешнего API — чтобы не долбить), транспорт инжектится (`transport` globale read by `fetch()`; по умолчанию `UrllibTransport` — stdlib urllib, без зависимостей; `MemoryTransport` — in-memory для тестов/локальной разработки без сети, тесты патчат через `mock.patch.object(fetch, 'transport', ...)`). Агрегаторы `fetch_repo_data`/`fetch_pypi_data`/`fetch_github_stats` (портфолио + GitHub-stats toggle: профиль владельца + топ-5 языков), чистая трансформация `aggregate_languages`. Опц. `GITHUB_TOKEN` из env поднимает лимит GitHub 60→5000/ч (хедеры собирает `_github_headers`). Браузер внешние API **не** дёргает — только `/api/projects/` и `/api/github/` ходят в сеть через адаптер. Решение — `docs/adr/0004-fetch-adapter.md`
- `main/resume.py` — авто-резюме: `context()` (ResumeProfile/ContactInfo/TimelineItem/Project/Skill → словарь для шаблона `resume/_body.html`; Опыт = реальные места работы, `prior`-сводка рельса исключена), `build_pdf()` (WeasyPrint `HTML(string=...).write_pdf()` с этим же `static/css/resume.css`), `write_pdf()`, `pdf_path()` (`STATIC_ROOT/resume/resume.pdf`, если записываем, иначе `static/resume/resume.pdf`). Страницы `GET /resume/` (HTML) и `GET /resume/pdf/` (`FileResponse`); перегенерация — сигналы в `main/signals.py` (гейт `settings.RESUME_AUTOGEN`; в тестах отключён) + команда `generate_resume` в деплое перед `collectstatic`. Решение — `docs/adr/0003-resume-generated-from-cms.md`.
- `templates/` — HTML templates
- `static/css/` — Styles
- `static/js/` — Scripts (`util.js` — общие `esc()` (XSS-экранирование), `prefersReducedMotion()` и `disclosurePanel(trigger, panel, onClose)` (панели-раскрытия: `aria-expanded`/`aria-controls`, закрытие по Esc с возвратом фокуса на триггер); `filter-state.js` — **Состояние фильтра портфолио** (GLOSSARY): единый владелец тег+роль, `window.filterState` (`get/setTag/setRole/clear/subscribe`, no-op при неизменении), модуль ничего не знает про панели; `page-chrome.js` — поверхность страницы (theme/localStorage, acid-градиенты hero+portfolio через `bindGradient` с гардом reduced-motion, scroll-reveal `reveal.observeAll()`/`reveal.now()` через `prefersReducedMotion()`, back-to-top; глобал `window.pageChrome`; кнопка `#back-to-top` в разметке — до тегов скриптов); github.js, portfolio.js, timeline.js, skills.js (владеет кэшируемым fetch `/api/skills/` — локальный promise модуля), contact.js (включает вайринг `#contact-btn` — панель роутится владельцем секции). Рендереры секций — модули в `static/js/` (timeline/skills/contact/github/portfolio); в `index.html` инлайн-скриптов нет (chrome-поведение в `page-chrome.js`, contact-toggle в `contact.js`, fetch навыков — локально в skills.js); `util.js` грузится первым и переиспользуется, `filter-state.js` — сразу за ним (до portfolio/skills), `page-chrome.js` — последним (после contact.js)
- `static/fonts/` — самoxost текстовых шрифтов (см. ниже `fonts.css`). Иконки навыков: **удалены** (см. `0020_remove_skill_icon`) — сайт рендерит навыки текст-тегами, админка использует бандл unfold (Material Symbols), свой subset и `IconPickerWidget` больше нет.
- `static/css/fonts.css` — **самохост** текстовых шрифтов (Inter 400/600/700 + Fira Code 400/700, подмножества latin + cyrillic, скачаны с Google Fonts css2 как woff2 в `static/fonts/`). В `<head>` внешний Google Fonts `<link>` убран — подключается только локальный `fonts.css` (без внешних запросов, `font-display: swap`). При добавлении нового веса/семейства — докачать woff2 и дописать `@font-face` в `fonts.css`.
- `static/favicon.svg`
- `static/og/og-image.png` — превью при шаринге (1200×630, `og:image`/`twitter:image`, `summary_large_image`); перегенерировать из шаблона при правке дизайна
- `deploy/` — конфиги прод-инфры в репо: `dossier.service` (systemd-юнит; секреты через `EnvironmentFile=-/etc/dossier/dossier.env`) и `nginx.conf` (pre-TLS vhost `kislyakov.pro` → gunicorn; TLS/redirect инжектит certbot). Восстановление VPS — `tools/provision-vps.sh` (wizard, см. `## Production`)
- `docs/research/` — заметки с первичных источников (деплой/платформа; каждая со ссылкой). Скилл `research` — для новых тем
- `pyproject.toml` + `uv.lock` — Python dependencies (uv; dev-зависимости в `[dependency-groups] dev`)

## Dev workflow
Чек-гейт перед коммитом/пушем: `./tools/gate.sh` — fail-fast (`set -euo pipefail`), тот же набор, что CI: ruff → mypy → pytest → makemigrations --check → migrate + audit_content → node --check по каждому `static/js/*.js`; exit 0 = зелёный. Ниже — те же проверки и остальные шаги по отдельности.
1. Install/update deps: `uv sync --frozen`
2. Lint: `uv run ruff check .` (правила в `ruff.toml`; Ruff в dev-группе)
3. Type check: `uv run mypy main/` (mypy + django-stubs в dev-группе; plugin `mypy_django_plugin`, настройки в `[tool.mypy]`/`[tool.django-stubs]` в pyproject.toml)
4. Tests: `uv run pytest` (pytest + pytest-django; настройки в `[tool.pytest.ini_options]` в pyproject.toml; `testpaths = ["main/tests"]`). Структура тестов зеркалит модули: `main/tests/` = `test_views.py` (страницы + JSON-API), `test_badges.py` (badge_utils + BadgePickerWidget), `test_audit.py`, `test_admin.py` (admin_reorder), `test_design.py` (CSS/JS-контракты), `test_fetch.py` (fetch-адаптер + MemoryTransport), `test_migrations.py`, `test_resume.py` (страницы/PDF/сигналы/сортировка), `test_seo.py` (JSON-LD Person), `test_taxonomy.py` (skill_size/tag_cloud/resolve_tag). Новый тест идёт в файл по модулю, а не в монолит
5. Audit контента: `uv run manage.py audit_content` — теги проектов ↔ навыки (кнопки Skills). E100 (тег без навыка) — выход 1; W101 (навык без совпадающего тега) — предупреждение. **Входит в gate.sh и CI-гейт** — там гоняется на свежем `migrate` (сид из data-migrations, консистентность коммита); против реального контента — выполнить на проде (`manage.py audit_content` с живой БД)
6. Smoke-верификация без браузера: `./tools/smoke.sh` (curl + python3 stdlib, без зависимостей). Проверяет `/`, статику, JSON-контракты `/api/skills/` `/api/projects/` `/api/tags/` `/api/timeline/` `/api/contact/` `/api/github/`, страницы `/resume/`, `/resume/pdf/` и SEO `/robots.txt` `/sitemap.xml`; код выхода 0 = всё ок. Локально — против запущенного `uv run manage.py runserver --insecure` (иначе статику не отдаёт: `DEBUG=False`), прод — `./tools/smoke.sh https://kislyakov.pro`
6b. Визуальный регресс в headless Chrome: `./tools/visual-probe.sh` (нужен google-chrome; CDP-драйвер — голый python3 stdlib, без зависимостей). Проверяет overflow на 1440/1024/768/640, контракты адаптива (таймлайн-рельс ≤1024, медиа карточек ≤768) и `prefers-reduced-motion` (marquee-анимация off). 14 проверок, код выхода 0 = всё ок. Аргумент = URL (по умолчанию `http://127.0.0.1:8000`), `PROBE_PORT` задаёт CDP-порт Chrome. Карточки портфолио рендерятся только при открытии панели — скрипт сам кликает `#portfolio-btn`
7. Наблюдение за CI после пуша: `./tools/ci-watch.sh <short-sha>` (токен из git credential store, ограниченный поллинг + видимый прогресс; exit 0 success / 1 failure / 2 timeout)
8. Run server: `uv run manage.py runserver` (статика только с `--insecure`)
9. Visit `http://127.0.0.1:8000/`
10. Синхронизация доков: если изменено поведение сайта или команды запуска — обновить README и AGENTS.md в рамках того же изменения. README держать тонким (что это, бейджи, запуск, деплой, контакты); инвентаризация фич живёт в `## Project overview` ниже

Дисциплина: тяжёлый баг — скилл `diagnosing-bugs` (сначала tight feedback loop, потом гипотезы); кодовая фича — скилл `tdd` (согласовать seams, red→green), словарь deep-module — `codebase-design`. Первичные факты по деплою/платформе — `docs/research/`.

## Production
- Domain: `kislyakov.pro` (reg.ru); VPS: `132.243.121.192` (Ubuntu 24.04, **общий** — на нём ещё 4 сайта)
- Nginx `deploy/nginx.conf` (pre-TLS vhost → gunicorn 127.0.0.1:8000) → `/etc/nginx/sites-available/dossier`; TLS + HTTP→HTTPS (www→root) инжектит certbot (Let's Encrypt, auto-renewal)
- systemd `deploy/dossier.service` → `/etc/systemd/system/dossier.service` (секреты — `/etc/dossier/dossier.env`, `EnvironmentFile=`)
- Static files: `/var/www/dossier/static/`
- Восстановление VPS с нуля: `tools/provision-vps.sh` (wizard: VPS+IP → DNS → SSH → GitHub secrets → пакеты → код+секреты → systemd → nginx → certbot → первый деплой). Запускается вручную, ставит **только** Dossier-vhost/юнит, прочие сайты не трогает
- Auto-deploy: GitHub Actions on push to `main`

## Auto-deploy
On push to `main` GitHub Actions сначала гоняет чек-гейт (`uv run ruff check .` + `uv run mypy main/` + `uv run pytest` + `makemigrations --check` + `migrate` + `audit_content` + `node --check` по каждому `static/js/*.js`) на Ubuntu; при его успехе — SSH into VPS and runs (`script_stop: true` + `set -euo pipefail` — упавшая команда валит джобу):
```
git fetch + git checkout -f -B main origin/main + git clean -fd → установка uv (если нет) → uv sync --frozen --no-dev → migrate → createcachetable → generate_resume → collectstatic → install deploy/dossier.service + daemon-reload → restart gunicorn → пост-рестарт health-check (curl 127.0.0.1:8000 в цикле, при провале — journalctl в лог CI и exit 1)
```
Чек-аут детерминированный (`reset` на `origin/main`, а не `git pull`) — устойчив к грязному/разъехавшемуся дереву на VPS. Юнит `dossier.service` ставится из репо при каждом деплое (дрейф конфига прод↔репо исключён). После деплоя джоба `verify` гоняет `tools/smoke.sh https://kislyakov.pro` и сверяет `static/**` байт-в-байт с репо — тихий не-задеплой падает в CI. `RestartSec=10` в юните — транзиентный сбой шага старта (наблюдался `208/STDIN` на shared-хосте) переживается сам, без «Start request repeated too quickly».
Required GitHub secrets: `VPS_HOST`, `VPS_SSH_KEY`

## Project overview
Personal portfolio / visiting card site for Sergey Kislyakov (Python Fullstack Developer).
- Design tokens in `:root`: монохром + кислотный лайм `#CDFF50` (fallback-акцент — правка одного токена через `color-mix`), типографическая шкала `--type-scale-*`, текст на карточках `--text-card*`
- Skills: сетка, сгруппированная по Категориям навыка (Backend / Web / DevOps / Bots & Integrations / Tools), пустые категории не показываются; кегль тега рассчитывается автоматически по частоте в тегах опубликованных проектов (`api_skills`: поле `tag` = резолв `filter_tag || имя`; пороги `taxonomy.skill_size`: 5+→xl / 3–4→lg / 1–2→md / 0→sm, поле `Skill.size` удалено — см. `0021_remove_skill_size`), старое curly-облако `{ skill }` убрано; названия и порядок категорий приходят с сервера (`categories` в `/api/skills/`), JS не хранит своих копий
- Hero: full-width oversized name (clamp-шкала), приглушённый курсорный градиент, scroll-reveal через IntersectionObserver, строка позиционирования «Python-разработчик: Django, FastAPI, Telegram-боты, парсинг и автоматизация»
- Timeline: вертикальный рельс справа `position: fixed` — виден на всём скролле (в hero с подписями дат, вне hero — компактная полоса 48px, подписи по наведению); markup вынесен из `.hero` на уровень `body` (page chrome); ≤1024px скрыт; **рельс привязан к периодам работы**: по одной точке на каждое из 8 мест (от «Март 2007» до «Январь 2026 — настоящее время»), подпись — начало периода, клик ведёт к соответствующей строке Опыта; проектных точек на рельсе нет (проекты — в панели Projects); клик по точке — скролл к строке секции Опыт + подсветка; при раскрытии любой панели (Проекты/Статистика/Контакты) рельс скрывается (`body:has(... .show)`), жёлоб 7rem у секции Projects снимается
- Опыт: секция-хронология `#experience` в `.content-body` (между Projects и Skills) — **только 8 реальных мест работы** из `/api/timeline/` → `jobs` (обратная хронология, роль и буллеты из многострочного `description`); даты — моно; сводка `prior`, проектные точки и `present` из секции убраны — проекты доступны только в панели Projects; рендерит `timeline.js` с экранированием `esc()`; на мобиле секция видна (рельс скрыт ≤1024px); при раскрытии раздела Проекты секция скрывается (`body:has(#portfolio.show) #experience`); старая detail-карточка `.tl-details` удалена (тикеты 06/10)
- Chrome в едином акценте: соц-ссылки/back-to-top — квадратные рамки `2px`, hover на лайме (`--accent`/`--accent-soft`), подписи uppercase-моно; aria-labels сохранены
- Marquee-строка технологий между hero и `.content-body` (page chrome, `aria-hidden`): бесшовный цикл `translateX(-50%)` из двух `.marquee-group`, статичный список (Python/Django/…) — декоративный, не CMS; `prefers-reduced-motion` → `animation: none`
- GitHub stats toggle (stars, repos, languages via GitHub API)
- Portfolio section with project cards (Django CMS, GitHub API + PyPI badges); при первом/каждом открытии панели, пока идут `/api/projects/` + `/api/tags/`, на экране крупный индикатор «Формируем список» и рядом счётчик прошедших миллисекунд (`performance.now()` + `setInterval`, очищается по `stopLoading()` после рендера, при ошибке и при закрытии панели) — задержка не выглядит зависшей
- Облако тегов проектов: `Project.tags` (JSONField, курируемые метки) → объединение тегов опубликованных Проектов в облако `{ тег: N }` (свой класс `.ptag` с curly в `::before`/`::after`, кегль по частоте **теми же бакетами, что и у навыков** — классы `ptag-xl|lg|md|sm`: 5+→xl / 3–4→lg / 1–2→md / 0→sm; размеры считает сервер — `main/taxonomy.py` (`tag_cloud`), облако рендерит кликер из `GET /api/tags/`), клик — фильтр списка (одиночный, `All` — сброс), комбинируется с фильтром по роли AND; тег без проектов не показывается; значения из API экранируются (`esc()`)
- Навыки — кликабельные кнопки: клик эмитит в **Состояние фильтра портфолио** (`window.filterState.setTag`, резолв-тег навыка `filter_tag || имя`, поле `tag` из `/api/skills/`); portfolio слушает состояние — при закрытой панели открывает Projects с фильтром, при открытой фильтрует список; подсветка кнопок — skills.js через `subscribe` (свой DOM, кнопка совпавшего тега — `.active`), portfolio чужую разметку не трогает; нет совпадений — явный empty-state `.portfolio-empty`; закрытие панели сбрасывает фильтр (`onClose → clear()`)
- Усиленная карточка проекта: таглайн + буллеты + бейджи + ссылки на светлой карточке (`--bg-card` поверхность, текст `--text-card*`); превью — `grid-template-columns: minmax(0,2fr) minmax(0,1fr)` (инфо/медиа), на ≤768px колонка медиа скрыта и сетка схлопывается в `1fr`, чтобы инфо занимало всю карточку; стаггер-reveal по `--i` при появлении/переключении — **eager-синхронный** (`revealNow`, без IntersectionObserver; названия пунктов списка вообще без `.reveal`), magnetic-hover на `--mag-x/--mag-y` (≤6px, `pointer: fine`, off при `prefers-reduced-motion`); все значения из API вставляются через `esc()`
- Placeholder медиа карточки (нет скриншота) — статичная монограмма проекта на лаймовом градиенте с сеткой (без анимаций, без призраков); на мобильном (≤768px, когда превью сворачивается в одну колонку) `.portfolio-preview-media` скрыта — всё серое пространство карточки занято инфо
- Dynamic badges from GitHub API, PyPI, PyPistats
- Резюме: `GET /resume/` — A4-страница из контента CMS (ResumeProfile/Опыт/Проекты/Навыки/Контакты), `GET /resume/pdf/` — PDF (WeasyPrint), перегенерируется сигналами при правке контента и командой `generate_resume` в деплое; в Опыте — реальные места работы из `/api/timeline/` (`jobs`, newest-first), `prior`-сводка рельса в PDF не попадает, многострочные описания превращаются в `<ul class="resume-bullets">` фильтром `resume_lines` (`main/templatetags/resume_tags.py`); кнопка «Резюме» в hero и «Скачать PDF» на странице
- Инженерная строка `.eng-strip` между marquee и контентом: mono uppercase, монохром + лаймовые ❋ (page chrome, `aria-hidden`)
- Light/dark theme toggle (dark default; light — `data-theme="light"` + localStorage)
- Contact: секция тремя крупными каналами (email / Telegram / GitHub) — сетка карточек `--bg-card` (иконка + тип моно + значение), метка `{ контакты: N }` (общий компонент `.sec-label` с Опытом); данные из ContactInfo через `/api/contact/` (сервер отдаёт готовые `href`/`external`/`type_label`, сборку ссылок делает `ContactInfo.href()`), рендер в index.html с экранированием `esc()` — клиент строит только иконки и разметку
- Back to top button
- Social link hover labels (icon slides, text appears)
- Responsive: breakpoints at 1024px, 768px, 640px
- All content managed via Django admin (Skills, Projects, TimelineItems, ContactInfo)
- Drag-and-drop reordering in admin (unfold `ordering_field` + AJAX save)
- Начальный контент (проекты/навыки/таймлайн) сеется через **data-migrations** в `main/migrations/` (см. `0005_add_devman_monitor_data.py`, `0007_add_support_bot_data.py`, `0008_add_quiz_bot_data.py`): `RunPython(forwards, backwards)` с `get_or_create` по `repo`/`name` и сдвигом `sort_order` существующих таймлайн-записей. `0010_skill_category.py` — schema + data миграция нового поля: `AddField` + `RunPython` с распределением по имени (`CATEGORY_BY_NAME`), в `backwards` — сброс на дефолт. `0012_project_tags.py` — schema + data сида тегов: `AddField` + `RunPython` c `filter`-first по `repo`. `0013_skill_filter_tag.py` — schema + data: `AddField` + `RunPython` сида `filter_tag` навыков (`FILTER_TAG_BY_NAME`) и тегов таглесс-проектов (`TAGS_BY_REPO`, update-only по `repo`, на проде 5 проектов). `0014_update_dossier_features.py` / `0015_dossier_html_tags.py` — контентные правки карточки Dossier (update-only по `repo`). `0016_add_skills_fastapi_github_pages.py` — `get_or_create` недостающих навыков с `sort_order = max + 1`. `0017_add_skills_python_pytest.py` — сиды `Python`/`pytest` (Python чинит dev-E100, pytest — HR-видимый скилл). `0018_dossier_ci_bullet.py` — замена буллета CI в features Dossier (update-only). `0019_add_dossier_pytest_tag.py` — тег `pytest` карточке Dossier (репо реально гоняет тесты через pytest; update-only по `repo`). `0024_sync_prod_projects.py` — полный контент-синк прод ↔ сид: 5 проектов, заведённых на проде через admin (opencode-py/ferma/devman-bot/dossier/online_library), зеркалятся `update_or_create` по `repo` (данные сняты с прод-БД), плюс тег `pymorphy3` → quiz-bot (W101). `0025_add_skills_for_synced_projects.py` — 15 навыков под теги новых проектов (E100): `get_or_create` с `sort_order = max + 1` (без `size` — поле удалено в 0021). `0026_fix_dossier_card.py` — фичи карточки Dossier: убран ошибочный Dialogflow-буллет (фича Support Bot), «56+ тестов» → 99, деплой-цепочка с health-check и визрегрессом (update-only по `repo`, reversible). `0027_add_fishshop_project.py` — проект FishShop (сверху, сдвиг остальных +1) + навыки `python-telegram-bot`/`Strapi` (E100) + синк 5 прод-записей таймлайна по дампу `/api/timeline/` и FishShop с глобальной хронологической нумерацией (`TYPE_ORDER`/`PROJECT_ORDER`; паритет «свежий migrate == прод»). `0028_add_admin_skills.py` — синк 5 навыков, заведённых на проде через admin (`Docker`/`Git`/`Ubuntu` → devops, `REST API`/`asyncio` → backend; категории зеркалят прод; на проде no-op, сид только на свежей БД). `0029_update_dossier_card.py` — правка карточки Dossier по факту: скриншот (raw-URL `docs/screenshot.png`, паттерн FishShop), verify-джоба в деплой-буллете, счётчик тестов убран из фич (не протухает), теги += `Ubuntu`/`systemd`/`opencode-py`, чипы бейджей выровнены с тегами (−`Git`, +`mypy`, +`systemd`; update-only, reversible). `0030_add_selfstorage_project.py` — проект SelfStorage (сверху, сдвиг остальных +1) + навык `ЮKassa` → backend (E100) + запись таймлайна «Октябрь 2026» после FishShop (present сдвинут +1; reversible). `0031_add_bakecake_project.py` — проект BakeCake (сверху, сдвиг остальных +1) + 4 навыка под новые теги (`Django REST Framework` → backend, `Vue 3`/`VeeValidate` → web, `pyright` → tools; E100) + запись таймлайна «Ноябрь 2026» после SelfStorage (present сдвинут +1; reversible). `0032_add_fastai_api_project.py` — проект FastAI API (сверху, сдвиг остальных +1) + навыки `DeepSeek`/`LangChain`/`MinIO`/`Gotenberg`/`uv` под теги (E100) + запись таймлайна «Ноябрь 2026» после BakeCake (present → 14; reversible). `0033_add_star_burger_project.py` — проект Star Burger (сверху, сдвиг остальных +1) + навыки `PostgreSQL`/`React` под теги (E100) + запись таймлайна «Октябрь 2026» после SelfStorage (BakeCake/FastAI → 13/14, present → 15; reversible). `0034_add_yandex_afisha_project.py` — проект Yandex Afisha (сверху, сдвиг остальных +1) + навыки `Leaflet`/`Vue 2` → web под теги (E100) + запись таймлайна «Июль 2026» (дата создания репо) после opencode-py (Support Bot..present сдвинуты на 9..16; reversible). `0035_sync_resume_experience.py` — синк с реальным резюме: 8 мест работы с датами/ролями/буллетами (`jobs` в `/api/timeline/`, обратная хронология), prior-сводка «Профессиональная деятельность» для компактного рельса, переписанный `present`, ResumeProfile и email `kislyakov84@yandex.ru`, навыки `SQLAlchemy`/`Alembic`/`Linux`; проекты и их теги не трогаются (update-only по `title`/`name`, reversible). `0036_fix_career_summary_year.py` — правка сводки рельса: Python-разработка с **2020** года (частная практика), а не с 2025 (update-only по `title`, reversible). Редактирование наполнения — через admin, массовое добавление новых проектов — через миграцию (чтобы попало на прод при пуше). Согласованность тегов ↔ навыков проверяется `uv run manage.py audit_content` (см. Dev workflow).

## Current CMS content
### Projects (14, порядок `sort_order`)
- **Yandex Afisha** — `skislyakow/yandex-afisha` — интерактивная карта интересных мест Москвы: метки на Leaflet, карточки мест с фото, WYSIWYG-редактор и JSON API на Django 6 (role: Web Development; теги: Python, Django, SQLite, Bootstrap, Leaflet, Vue 2, REST API)
- **Star Burger** — `skislyakow/star-burger` — сайт доставки еды на Django: витрина с корзиной и заказом по подписанным ссылкам, панель менеджера с геокодером Яндекса, PostgreSQL + React за nginx, живой на star-burger.kislyakov.pro (role: Fullstack Development; теги: Python, Django, Django REST Framework, PostgreSQL, React, JavaScript, Bootstrap, Nginx, Gunicorn, GitHub Actions, systemd, mypy, pytest, uv)
- **FastAI API** — `skislyakow/fastai-api` — генератор сайтов на FastAPI: DeepSeek + LangGraph стримит HTML, картинки Unsplash, хранение в S3 (MinIO), скриншоты Gotenberg (role: Python API Development; теги: Python, FastAPI, Pydantic, DeepSeek, LangChain, MinIO, Gotenberg, REST API, uv)
- **BakeCake** — `skislyakow/BakeCake` — конструктор тортов с живым SVG-предпросмотром: оплата ЮKassa, личный кабинет, админка с аналитикой (role: Fullstack Development; теги: Python, Django, Django REST Framework, Vue 3, VeeValidate, SQLite, Bootstrap, HTML, CSS, JavaScript, Nginx, Gunicorn, GitHub Actions, systemd, ЮKassa, pytest, pyright)
- **SelfStorage** — `skislyakow/SelfStorage` — сервис аренды складских боксов: каталог, визард оформления, оплата ЮKassa, QR-доступ, уведомления и письма (role: Fullstack Development; теги: Python, Django, SQLite, Bootstrap, HTML, CSS, JavaScript, Nginx, Gunicorn, GitHub Actions, systemd, mypy, ЮKassa)
- **FishShop** — `skislyakow/FishShop` — магазин морепродуктов в Telegram: каталог/корзина на python-telegram-bot, бэкенд — Strapi, состояния в Redis (role: Bot Development; теги: Python, Telegram, python-telegram-bot, requests, Redis, Strapi)
- **Opencode Python SDK** — `skislyakow/opencode-py` — Python SDK для open source AI coding агента, на PyPI (role: Python SDK Development; теги: Python, httpx, Pydantic, PyPI, opencode-py)
- **Ferma** — `skislyakow/ferma` — ферма Telegram-каналов: парсинг, фильтры, автоперевод, CPA (role: Fullstack Development; теги: Python, FastAPI, SQLite, VK API, requests)
- **Devman Bot** — `skislyakow/devman-bot` — бот уведомлений о проверке работ на Devman (role: Bot Development; теги: Python, Telegram, requests, python-dotenv)
- **Dossier** — `skislyakow/dossier` — этот сайт: Django 6, zero-dep JS/CSS, CI/CD, авто-резюме (role: Fullstack Development; теги: Python, Django, Nginx, Gunicorn, GitHub Actions, HTML, CSS, JavaScript, pytest, mypy, Ubuntu, systemd, opencode-py)
- **Онлайн библиотека** — `skislyakow/online_library` — статический сайт 92 книг, Jinja2 + Bootstrap 5, GitHub Pages (role: Web Development; теги: Python, Jinja2, Bootstrap, GitHub Pages)
- **Devman Monitor** — `skislyakow/Devman-monitor` — монитор systemd-сервиса с уведомлениями в Telegram (role: Bot Development; теги: Python, systemd, Telegram)
- **Support Bot** — `skislyakow/support-bot` — поддержка в TG/VK на Dialogflow (aiogram + vk_api) (role: Bot Development; теги: Python, aiogram, Dialogflow, Telegram, VK)
- **Quiz Bot** — `skislyakow/quiz-bot` — викторина в TG/VK на ~300k вопросов: aiogram + vkbottle, состояние в Redis, нормализация через pymorphy3 (НЕ на PyPI → только github-бейджи) (role: Bot Development; теги: Python, aiogram, vkbottle, Redis, Telegram, VK, pymorphy3)

### Skills
`Python`, `pytest`, `mypy`, `FastAPI`, `GitHub Pages`, `Django`, `HTML`, `CSS`, `JavaScript`, `Bootstrap`, `Jinja2`, `Nginx`, `Gunicorn`, `GitHub Actions`, `SQLite`, `httpx`, `requests`, `Pydantic`, `PyPI`, `opencode-py`, `python-telegram-bot`, `Strapi`, `systemd`, `python-dotenv`, `Telegram Bot API`, `Dialogflow`, `aiogram`, `vk_api`, `Redis`, `vkbottle`, `VK API`, `pymorphy3`, `Docker`, `Git`, `Ubuntu`, `REST API`, `asyncio`, `ЮKassa`, `Django REST Framework`, `Vue 3`, `VeeValidate`, `pyright`, `DeepSeek`, `LangChain`, `MinIO`, `Gotenberg`, `uv`, `PostgreSQL`, `React`, `Leaflet`, `Vue 2`, `SQLAlchemy`, `Alembic`, `Linux`

### ResumeProfile / ContactInfo
`id=1`: **Кисляков Сергей Викторович** · `Python Developer (middle)` · Воронеж, готов к переезду в Москву/Санкт-Петербург; summary из реального резюме («надёжный Python-бэкенд, API-интеграции, инфраструктура» + карьерная цель), образование — ВЭПИ 2017, Прикладная информатика в экономике + сертификат по SQL (2026). Контакты: `kislyakov84@yandex.ru` (email, предпочитаемый канал), `@kislyakow` (Telegram), `skislyakow` (GitHub); телефон на сайте не публикуется.

## CMS models
- **Skill** — name, category (backend/web/devops/bots/tools), filter_tag (тег проекта для клика-фильтра, пусто → имя навыка), sort_order (размер не хранится — кегль вычисляется в `/api/skills/` по тегам опубликованных проектов)
- **Project** — title, repo, pypi, role, tagline, features (JSON), tags (JSON, список строк), links (JSON), badges_config (JSON), screenshot (URL), sort_order, is_published
- **TimelineItem** — item_type (prior/job/project/present), date_label, title, description, repo, url, role, date_range, sort_order
- **ContactInfo** — contact_type (email/telegram/github), label, value, sort_order
- **ResumeProfile** — full_name, headline, summary, location, education (singleton `id=1`, `load()`; стартовый контент сидится миграцией `0023_seed_resume_profile`)

## Adding a project to portfolio
Admin: Main → Projects → Add. Fill:
- Repo: `skislyakow/repo-name`
- PyPI: package name (optional, enables PyPI + PyPistats badges)
- Role: e.g. "Python SDK Development" (maps to placeholder theme)
- Features: JSON list of strings
- Tags: JSON list of short stack labels, e.g. `["Django", "aiogram"]` (попадают в облако тегов секции Projects)
- Badges: JSON array `[{"label": "pypi", "source": "pypi_version"}]`
- Links: JSON dict `{"pypi": "https://...", "www": "https://..."}`

Drag-and-drop the `drag_indicator` handle in the list view to reorder. Changes save automatically via AJAX.

Чтобы новый проект/навык попал на прод при пуше — оформляйте массовое добавление через **data-migration** (паттерн `0008_add_quiz_bot_data.py`): `RunPython` + `get_or_create` по `repo`/`name`, со сдвигом `sort_order` таймлайн-записей в `backwards`. Секция Skills, облако навыков и placeholder-карточки портфолио (`portfolio.js`) читают `/api/skills/` (включая `category` и `tag`) динамически — добавление `Skill` само обновляет эти места, правка JS не нужна. Облако тегов в портфолио рендерится из `GET /api/tags/` (`main/taxonomy.tag_cloud`).

### Dynamic badge sources
Единый источник правды — реестр `BADGE_SOURCES` в `main/badge_utils.py` (`source → {label, icon, group, resolve}`); каталог пикера в админке (`widgets.py`) строится из него, рассинхрон невозможен, покрывается `BadgeSourceRegistryTest`. Новый источник бейджа = одна запись в реестре (лейбл, иконка, резолвер).

| Source | Data | Requires |
|---|---|---|
| `github_stars` | stargazers_count | repo |
| `github_forks` | forks_count | repo |
| `github_issues` | open_issues_count | repo |
| `github_license` | spdx_id | repo |
| `github_lang` | primary language | repo |
| `github_size` | repo size (KB/MB) | repo |
| `github_created` | created date | repo |
| `github_updated` | last push date | repo |
| `pypi_version` | latest version | `pypi` field |
| `pypi_python` | requires_python | `pypi` field |
| `pypi_license` | license | `pypi` field |
| `pypistats_month` | downloads/month | `pypi` field |
| `pypistats_total` | total downloads | `pypi` field |

Then push to `main` — site updates automatically.

## Agent skills

### Issue tracker

Local markdown under `.scratch/<feature>/`. See `docs/agents/issue-tracker.md`.

### Triage labels

Five canonical roles as-is (`needs-triage`, `needs-info`, `ready-for-agent`, `ready-for-human`, `wontfix`). See `docs/agents/triage-labels.md`.

### Domain docs

Single-context: `GLOSSARY.md` + `docs/adr/` at the repo root. See `docs/agents/domain.md`.

### Research notes

Первичные факты по деплою/платформе — `docs/research/` (каждая заметка со ссылкой на первоисточник). Новые темы — скилл `research`.

## To-do

### Наблюдаемость / мониторинг
- [ ] Мониторинг доступности + авто-восстановление nginx — **запланировано, не реализовано**: отдельный проект `uptime-monitor` (внешний probe на GitHub Actions cron каждые 5 мин + on-host агент `nginx-guard` с авто-рестартом nginx при валидном `nginx -t`), алерты в Telegram. План: `.scratch/uptime-monitor/spec.md`, тикеты `01–08` в `.scratch/uptime-monitor/issues/`. Причина: инцидент 5–8 ноября 2026 — битый `header-dump-test.conf` + рестарт от `unattended-upgrade` уронили nginx, все 5 сайтов хоста лежали 3 дня без оповещения

### SEO / видимость
- [x] `og:image` / `twitter:image` (1200×630, `static/og/og-image.png`, `summary_large_image`) — превью при шаринге (сгенерировано Chrome headless из шаблона; при правке дизайна перегенерировать и обновить `<meta og:image>` в `<head>`)

### Код / доступность
- [x] Светлая тема (`data-theme="light"`) — глаз-чек пройден пользователем (моб. верстка скрыта `portfolio-preview-media`, см. тикет 12)
- [x] XSS: `util.js` определяет единственный `esc()` и грузится первым; им экранируют github.js (данные GitHub API, закрыто в тикете 13), portfolio.js, секция Skills, timeline.js и contact-рендер
- [x] Тесты на основные view/home page (HomeViewTest + ApiTimeline/ApiContact/ApiSkills/ApiProjects/ApiGithub — закрыто в тикете 15)
- [x] mypy в CI (mypy + django-stubs в dev-группе, `[tool.mypy]` + `[tool.django-stubs]`; чек-гейт в deploy.yml: step `mypy main/`; локально — `uv run mypy main/`; закрыто в тикете 15)

## Ограничения (наследие «Идеи с …», все пункты внедрены)
- Стек не меняем: zero-dependency vanilla JS/CSS, без сборщика (нет Vite/webpack/React/Vue/HTMX), не тащим библиотеки (GSAP/Three.js) — декоративными фичами это не оправдано
- Бургер-меню не делаем: на визитке важна видимость ссылок; видеобэкграунда нет (тяжёлый, нет контента)
- Анимации — только с уважением `prefers-reduced-motion`; декоративные без контента не добавляем
