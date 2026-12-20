FROM python:3.12-slim
WORKDIR /app
COPY . /app
ENV PORT=8000 ALLOW_DEV_TOKENS=0 DATABASE_PATH=/tmp/patients.sqlite3
EXPOSE 8000
CMD ["python3", "app.py"]
