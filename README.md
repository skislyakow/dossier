# Dossier

Персональный сайт-визитка Сергея Кислякова — Python Fullstack Developer.

🌐 [kislyakov.pro](https://kislyakov.pro/) · 📄 [Резюме (HTML)](https://kislyakov.pro/resume/) · [Резюме PDF](https://kislyakov.pro/resume/pdf/) · ✉️ [Контакты](#контакты)

![Скриншот сайта](docs/screenshot.png)

## Технологии

![Python](https://img.shields.io/badge/Python-3776AB?style=flat-square&logo=python&logoColor=white&labelColor=3776AB)
![Django](https://img.shields.io/badge/Django-092E20?style=flat-square&logo=django&logoColor=white&labelColor=092E20)
![HTML5](https://img.shields.io/badge/HTML5-E34F26?style=flat-square&logo=html5&logoColor=white&labelColor=E34F26)
![CSS3](https://img.shields.io/badge/CSS3-1572B6?style=flat-square&logo=css3&logoColor=white&labelColor=1572B6)
![JavaScript](https://img.shields.io/badge/JavaScript-F7DF1E?style=flat-square&logo=javascript&logoColor=black&labelColor=F7DF1E)
![Nginx](https://img.shields.io/badge/Nginx-009639?style=flat-square&logo=nginx&logoColor=white&labelColor=009639)
![Gunicorn](https://img.shields.io/badge/Gunicorn-499848?style=flat-square&logo=gunicorn&logoColor=white&labelColor=499848)
![Git](https://img.shields.io/badge/Git-F05032?style=flat-square&logo=git&logoColor=white&labelColor=F05032)
![GitHub Actions](https://img.shields.io/badge/GitHub_Actions-2088FF?style=flat-square&logo=githubactions&logoColor=white&labelColor=2088FF)
![Ubuntu](https://img.shields.io/badge/Ubuntu-E95420?style=flat-square&logo=ubuntu&logoColor=white&labelColor=E95420)

![CI](https://github.com/skislyakow/dossier/actions/workflows/deploy.yml/badge.svg)
![Ruff](https://img.shields.io/badge/Ruff-D7FF64?style=flat-square&logo=ruff&logoColor=black&labelColor=D7FF64)
![mypy](https://img.shields.io/badge/mypy-18BACB?style=flat-square&logoColor=white&labelColor=18BACB)
![audit_content](https://img.shields.io/badge/audit_content-ok-2ea44f?style=flat-square&logoColor=white&labelColor=2ea44f)

## Возможности

- **Портфолио** — Усиленные карточки проектов: таглайн, буллеты результата, бейджи (GitHub API, PyPI, PyPistats) и ссылки на светлой карточке; каскадное появление без скролл-обсервера, список названий виден сразу, умеренный magnetic-hover (отключается при `prefers-reduced-motion`); фильтры списка: по роли (curly `{ роль: N }`), облако тегов `{ тег: N }` с кеглем по частоте и кликабельные навыки — клик по технологии открывает портфолио и фильтрует по тегу; пока идут `/api/projects/` и `/api/tags/`, на экране крупная надпись «Формируем список» с живым счётчиком миллисекунд — задержка не выглядит зависшей
- **Опыт** — секция-хронология только из реальных мест работы (8 записей из `/api/timeline/`, обратная хронология), вертикальная лента с датами; проекты — только в панели Projects; справа — рельс-навигатор из двух точек (начало карьеры и «сейчас»; в hero — с датами, дальше — компактная полоса с подписями по наведению), клик по точке ведёт к строке секции
- **Навыки по категориям** — секция Skills — сетка, сгруппированная по зонам экспертизы (Backend / Web / DevOps / Bots & Integrations / Tools), пустые категории не показываются
- **Контакты** — секция тремя крупными каналами (email / Telegram / GitHub): карточки из ContactInfo с меткой `{ контакты: N }`, ссылки кликабельны (mailto / t.me / github.com)
- **Резюме** — [`GET /resume/`](https://kislyakov.pro/resume/) отдаёт A4-страницу, сгенерированную из контента CMS (профиль, опыт, проекты, навыки, контакты), кнопка «Скачать PDF» → [`/resume/pdf/`](https://kislyakov.pro/resume/pdf/); PDF (WeasyPrint) перегенерируется сигналами при правке контента и командой `generate_resume` при деплое
- **Светлая/тёмная тема** — GitHub-style light + dark, переключатель в hero, сохраняется в localStorage
- **Marquee-строка технологий** — бесшовная бегущая строка между hero и контентом (анимация отключается при `prefers-reduced-motion`)
- **SEO** — `GET /robots.txt` (закрывает `/admin/` и `/api/`, указывает sitemap) и `GET /sitemap.xml` (канонические `/` и `/resume/` из `SITE_URL`); на главной — schema.org `Person` (JSON-LD) из контента CMS
- **Соцсети с hover-лейблами** — иконка съезжает влево, появляется название (квадратные рамки, акцент на hover)
- **Django admin (unfold)** — управление контентом: навыки, проекты, опыт, контакты; drag-and-drop сортировка записей
- **Production-стек**: Django + Gunicorn + Nginx на Ubuntu VPS
- **CI/CD**: GitHub Actions (чек-гейт: ruff + mypy + 106 тестов + `makemigrations --check` + `audit_content` + `node --check`; автодеплой при пуше в main)
- **Аудит контента** — `uv run manage.py audit_content`: сверяет теги проектов с навыками, чтобы у каждой технологии была кликабельная кнопка (выход 1 при ошибке); гоняется в чек-гейте/CI
- **Smoke-верификация** — `./tools/smoke.sh`: без браузера проверяет `/` и статику, затем JSON-контракты `/api/skills/` `/api/projects/` `/api/tags/` `/api/timeline/` `/api/contact/` `/api/github/`, страницы `/resume/` `/resume/pdf/` и SEO `/robots.txt` `/sitemap.xml`; код выхода 0 = всё ок

## Качество кода

- **106 автотестов** (Django `TestCase` через `pytest`) — `uv run pytest`
- Типизация `mypy` (django-stubs), линтинг `ruff`
- **Аудит контента**: `uv run manage.py audit_content` — согласованность тегов проектов ↔ навыков (кликабельность секции Skills)
- **Smoke-проверка**: `./tools/smoke.sh` (curl + python3, без зависимостей) — локально: `uv run manage.py runserver --insecure` + `./tools/smoke.sh`; против прода: `./tools/smoke.sh https://kislyakov.pro`
- **Визуальный регресс**: `./tools/visual-probe.sh` (google-chrome headless) — overflow на 1440/1024/768/640, контракты адаптива (рельс ≤1024, медиа ≤768), `prefers-reduced-motion`; 14 проверок
- **CI-гейт** (GitHub Actions): ruff + mypy + тесты + `makemigrations --check` + `audit_content` + `node --check` — каждый пуш в `main`

## Инженерная практика

- **[`AGENTS.md`](AGENTS.md)** — дев-процесс проекта: чек-гейт перед коммитом (ruff → mypy → pytest → миграции → `audit_content` → `node --check`), дисциплина багов/фич, структура кода
- **[`docs/adr/`](docs/adr/)** — архитектурные решения (таксономия, реестр бейджей, fetch-адаптер, резюме из CMS); словарь домена — [`GLOSSARY.md`](GLOSSARY.md)
- **Контент — через миграции**: стартовые проекты/навыки сеются data-миграциями (`main/migrations/`), правки наполнения — через Django admin

## Запуск

```bash
uv sync --frozen
uv run manage.py runserver
```

Откройте http://127.0.0.1:8000/

Нужен [uv](https://docs.astral.sh/uv/): `pip install uv`.

## Деплой

При пуше в ветку `main` GitHub Actions автоматически деплоит сайт на VPS:

```
git pull → uv sync --frozen --no-dev → migrate → createcachetable → generate_resume → collectstatic → restart gunicorn
```

VPS: Ubuntu 24.04 | Nginx → Gunicorn (127.0.0.1:8000) | systemd | HTTPS (Let's Encrypt)

Конфиги инфры — в `deploy/` (`dossier.service`, `nginx.conf`). Поднять/восстановить VPS с нуля — `tools/provision-vps.sh` (пошаговый wizard: DNS → SSH → GitHub secrets → пакеты → systemd → nginx → certbot → первый деплой).

## Контакты

- GitHub: [skislyakow](https://github.com/skislyakow)
- Telegram: [@kislyakow](https://t.me/kislyakow)
