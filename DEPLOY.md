# Deploy New Auto Palace with Docker

Three containers: `web` (Nginx + React), `api` (NestJS), `db` (PostgreSQL 16, data kept in a volume).
Only `web` is exposed, on port 8080. Nginx forwards `/api` to the backend.

## 1. Install
Docker Desktop (start it and wait until it says it is running) and Git.

## 2. Configure
In the folder that has `docker-compose.yml`:

    Copy-Item .env.example .env
    notepad .env

Set your own DB_PASSWORD and a long random JWT_SECRET.

## 3. Start

    docker compose up -d --build
    docker compose ps

Wait until `db` and `api` show healthy.

## 4. Create your owner account (first time only)

    docker compose exec -e OWNER_USERNAME=umaima -e OWNER_NAME="Umaima Ehsan" -e OWNER_PASSWORD=ChooseYourOwn123 api node dist/database/create-owner.js

Replace the password. Open http://localhost:8080 and sign in.

For a viva with sample data, run this **instead** (on an empty database):

    docker compose exec -e SEED_DEFAULT_PASSWORD=ChooseYourOwn123 api node dist/database/seed.js

It creates the demo accounts; the owner is `malik.wajahat`.

## 5. Push to GitHub
Create an empty private repository named `new-auto-palace` at github.com/new, then:

    git config --global user.name "umaimaehsan36-git"
    git config --global user.email "umaimaehsan36@gmail.com"
    git init
    git add .
    git status
    git commit -m "Add Docker deployment"
    git branch -M main
    git remote add origin https://github.com/umaimaehsan36-git/new-auto-palace.git
    git push -u origin main

Check in `git status` that `.env` is not listed. Git opens a browser window to sign in.
If your instructor needs to see the repository, add them under Settings > Collaborators.

## Useful commands
    docker compose logs -f api     # see errors
    docker compose down            # stop, data is kept
    docker compose down -v         # stop and DELETE the database

## Notes
- This runs on the computer where Docker is running. A public link needs a server with Docker, a domain and HTTPS.
- Email is off. There are no database migrations: `docker/schema.sql` only runs on an empty volume.
