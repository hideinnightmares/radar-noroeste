# Radar Noroeste · Empleos en San Miguel, Bella Vista, Pilar y Moreno

Página web que recopila ofertas laborales de portales argentinos (**Bumeran, ZonaJobs, Computrabajo, Indeed** y opcionalmente **Google Jobs** vía SerpApi) filtradas exclusivamente para **San Miguel, Bella Vista, Muñiz, Pilar (y Parque Industrial), Moreno (Paso del Rey, Francisco Álvarez, La Reja, Trujui), Malvinas Argentinas, Tortuguitas, Grand Bourg, Los Polvorines y José C. Paz**, eliminando duplicados entre portales y descartando falsos positivos como *San Miguel del Monte*, *San Miguel de Tucumán* o *González Moreno*.

## Modo Web Compartida (GitHub Pages + GitHub Actions)

* **Actualización automática cada 6 horas:** el flujo `.github/workflows/deploy.yml` ejecuta `scripts/export_static.py`, actualiza `frontend/public/data/jobs.json` conservando historial y nuevos ingresos, compila la web en modo estático (`VITE_STATIC_MODE=true`) y la publica gratis 24/7 en **GitHub Pages**.
* **Seguimiento privado por persona:** cada amigo que abre el link guarda sus propios *Guardados*, *Postulados*, *Descartados*, *Notas* y *Palabras a ocultar* en su propio navegador (`localStorage`), sin pisarse entre usuarios y sin necesidad de crear cuenta. Además puede exportar/importar su respaldo en JSON o bajar el listado en CSV.
* **Sumar Google Jobs (LinkedIn, Glassdoor y más) en la nube:** en GitHub, andá a **Settings → Secrets and variables → Actions → New repository secret**, creá el secreto `SERPAPI_KEY` con tu clave gratuita de [serpapi.com](https://serpapi.com/users/sign_up) y volvé a ejecutar el workflow (o esperá la próxima actualización automática).

## Modo Local en tu PC (opcional)

Si también querés correrlo en tu computadora con servidor FastAPI + SQLite local, hacé doble clic en `iniciar.bat` (o ejecutá `.\.venv\Scripts\python.exe run.py`).
