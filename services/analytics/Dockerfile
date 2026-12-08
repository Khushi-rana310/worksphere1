FROM python:3.12-slim

WORKDIR /app
COPY . /app
RUN pip install --no-cache-dir .[service] \
    && useradd --create-home --uid 10001 analytics
USER analytics

ENV PYTHONUNBUFFERED=1
EXPOSE 8000
HEALTHCHECK --interval=30s --timeout=5s --retries=3 CMD python -c "import urllib.request; urllib.request.urlopen('http://127.0.0.1:8000/health')"
CMD ["python", "-m", "uvicorn", "worksphere_analytics.service.main:app", "--host", "0.0.0.0", "--port", "8000"]
