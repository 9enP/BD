#!/bin/bash
# Запуск сервера Django (8000) и интерфейса React (5173)
cd "$(dirname "$0")"
(cd backend && python3 manage.py runserver 8000) &
(cd frontend && npm run dev) &
sleep 2 && open http://localhost:5173
wait
